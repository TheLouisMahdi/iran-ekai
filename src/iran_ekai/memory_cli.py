"""Historical, event, query and scheduler commands without altering legacy entrypoints."""

import hashlib
import json
import math
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from . import analysis, events, history, memory, scheduler
from .cpi_memory import remember_cpi
from .timebase import utc


def add_commands(commands):
    root=commands.add_parser("memory",help="Collect, query and analyse point-in-time economic records")
    sub=root.add_subparsers(dest="memory_action",required=True)

    def cmd(name):
        p=sub.add_parser(name)
        p.add_argument("--db",required=True,type=Path)
        return p

    h=cmd("collect")
    h.add_argument("--source",required=True,choices=history.JOBS)
    h.add_argument("--from",dest="first")
    h.add_argument("--to",dest="last")
    local=cmd("import-eia")
    local.add_argument("--file",required=True,type=Path)
    local.add_argument("--proof",required=True,type=Path)
    cpi=cmd("import-cpi")
    cpi.add_argument("--run-id",required=True,type=int)
    cpi.add_argument("--comparative",action="store_true")
    ev=cmd("import-events")
    ev.add_argument("--file",type=Path,required=True)
    cmd("series")
    for name in ("query","timeline","event-study","association","profile","scenarios","quality","moves"):
        p=cmd(name)
        p.add_argument("--as-of")
        if name in {"query","timeline","association","profile","scenarios","quality","moves"}:
            p.add_argument("--from",dest="first",default="0001-01-01")
            p.add_argument("--to",dest="last",default="9999-12-31")
        if name!="timeline":
            p.add_argument("--series",required=True)
        else:
            p.add_argument("--variable")
            p.add_argument("--category",choices=sorted(events.CATEGORIES))
        if name=="event-study":
            p.add_argument("--event-id",required=True)
            p.add_argument("--anchor",choices=("announced","effective","scheduled"),default="announced")
            p.add_argument("--pre",type=int,default=30)
            p.add_argument("--post",type=int,default=5)
            p.add_argument("--benchmark")
            p.add_argument("--strict-replay",action="store_true")
        if name=="association":
            p.add_argument("--right",required=True)
            p.add_argument("--lag",type=int,default=3)
        if name in {"profile","scenarios"}:
            p.add_argument("--window",type=int,default=14)
        if name=="scenarios":
            p.add_argument("--anchor",required=True)
        if name=="moves":
            p.add_argument("--lookback",type=int,default=7)
            p.add_argument("--limit",type=int,default=5)
            p.add_argument("--min-return",type=float,default=0.02)
    for name in ("tick","health"):
        p=cmd(name)
        p.add_argument("--config",type=Path,required=True)


def _read(path,limit):
    with path.open("rb") as stream:
        value=stream.read(limit+1)
    if len(value)>limit:
        raise ValueError("input file exceeds limits")
    return value


def _import_eia(db,path,proofpath,now):
    raw=_read(path,2_000_000)
    proof=json.loads(_read(proofpath,32_000))
    seen=utc(proof["retrieved_at"])
    if (seen>now or proof["url"]!=history.BRENT or proof["dataset"]!="DCOILBRENTEU"
            or hashlib.sha256(raw).hexdigest()!=proof["sha256"]):
        raise ValueError("Brent archive evidence mismatch")
    series,points,_=history.eia(raw,seen)
    return memory.ingest(db,series,points,source_url=history.BRENT,received_at=seen,raw=raw)|{
        "status":"stored","acquisition":"attributed_offline_archive"}


def _daily(db,name,cutoff,first="0001-01-01",last="9999-12-31"):
    series=next((s for s in memory.definitions(db) if s["id"]==name),None)
    if not series or series["frequency"]!="daily":
        raise ValueError("analysis requires a known daily series")
    return analysis.daily_returns(memory.observations(db,name,cutoff,first=first,last=last))


def _event_date(e,anchor):
    if anchor=="scheduled":
        value=e["scheduled_effective_at"]
        if not value:
            raise ValueError("event has no scheduled time")
        return utc(value).date(),"scheduled_exact_utc",utc(value)
    exact,minute=e[anchor+"_at"],e[anchor+"_date"]
    if exact:
        return utc(exact).date(),anchor+"_exact_utc",utc(exact)
    if not minute:
        raise ValueError(f"actual {anchor} date unknown. Choose an evidenced anchor.")
    d=memory.day(minute)
    return d,anchor+"_local_date_only",datetime.combine(d,datetime.min.time(),tzinfo=ZoneInfo(e["time_zone"]))


def _study(args,cutoff):
    event=next((r for r in events.timeline(args.db,cutoff) if r["id"]==args.event_id),None)
    if not event:
        raise ValueError("event is not known at the requested cutoff")
    pivot,precision,frozen=_event_date(event,args.anchor)
    if not 3<=args.pre<=365 or not 0<=args.post<=60:
        raise ValueError("invalid event window")
    first=(pivot-timedelta(days=args.pre+1)).isoformat()
    last=(pivot+timedelta(days=args.post)).isoformat()
    baseline_cutoff=min(cutoff,utc(frozen)) if args.strict_replay else cutoff
    full=_daily(args.db,args.series,cutoff,first,last)
    baseline=_daily(args.db,args.series,baseline_cutoff,first,(pivot-timedelta(days=1)).isoformat())
    benchmarks={}
    if args.benchmark:
        benchmarks={"benchmark":_daily(args.db,args.benchmark,cutoff,first,last),
                    "baseline_benchmark":_daily(args.db,args.benchmark,baseline_cutoff,first,last)}
    result=analysis.event_window(full,baseline,pivot.isoformat(),pre=args.pre,post=args.post,**benchmarks)
    return result | {"event":event["id"],"anchor_precision":precision,"as_of":memory.instant(cutoff),
        "baseline_cutoff":memory.instant(baseline_cutoff),
        "vintage_mode":"pre_event_replay" if args.strict_replay else "retrospective_as_of",
        "series":args.series,"benchmark_series":args.benchmark,
        "calendar_note":"Date-only anchors are civil-date approximations. The event-date return may include pre-announcement moves."}


def _quality(rows):
    from collections import Counter
    coverage={"rows":len(rows),"numeric":sum(r["value"] is not None for r in rows),
              "explicit_missing":sum(r["value"] is None for r in rows)}
    if not rows:
        return coverage|{"status":"unavailable"}
    labels=[memory.day(r["period"]) for r in rows]
    lengths=Counter((b-a).days for a,b in zip(labels,labels[1:]) if (b-a).days>1)
    return coverage|{"status":"reported","first":labels[0].isoformat(),"last":labels[-1].isoformat(),
                     "day_gap_lengths":dict(sorted(lengths.items())),
                     "note":"Calendar gaps may include non-session or monthly periods. No gaps are filled."}


def _moves(args,cutoff,returns):
    if (not 1<=args.lookback<=60 or not 1<=args.limit<=50
            or not math.isfinite(args.min_return) or args.min_return<0):
        raise ValueError("invalid move query")
    definition=next(s for s in memory.definitions(args.db) if s["id"]==args.series)
    relevant=events.timeline(args.db,cutoff,variable=definition["variable"])
    selected=sorted(((k,r) for k,r in returns.items() if r>=args.min_return),
                    key=lambda pair:(-pair[1],pair[0]))[:args.limit]
    output=[]
    for label,value in selected:
        before=(memory.day(label)-timedelta(days=args.lookback)).isoformat()
        candidates=[{"id":e["id"],"date":e["timeline_date"],"anchor":e["timeline_anchor"],
                     "verification":e["verification"]} for e in relevant if before<=e["timeline_date"]<label]
        output.append({"period":label,"return":value,"preceding_events":candidates})
    return {"moves":output,"return_sample_n":len(returns),"positive_return_floor":args.min_return,
            "event_lookback_calendar_days":args.lookback,"limitations":analysis.NO_CAUSAL}


def run(args):
    action=args.memory_action
    now=datetime.now(UTC)
    cutoff=utc(getattr(args,"as_of",None) or now)
    if cutoff>now:
        raise ValueError("as-of cutoff is in the future")
    if action=="collect":
        return history.collect(args.db,args.source,first=args.first,last=args.last)
    if action=="import-eia":
        return _import_eia(args.db,args.file,args.proof,now)
    if action=="import-cpi":
        return remember_cpi(args.db,args.run_id,comparative=args.comparative)
    if action=="import-events":
        return events.import_events(args.db,json.loads(_read(args.file,2_000_000)),now)
    if action=="series":
        return memory.definitions(args.db)
    if action=="timeline":
        return events.timeline(args.db,cutoff,variable=args.variable,category=args.category,
            first=args.first,last=args.last)
    if action in {"query","quality"}:
        rows=memory.observations(args.db,args.series,cutoff,first=args.first,last=args.last)
        return rows if action=="query" else _quality(rows)
    if action=="event-study":
        return _study(args,cutoff)
    if action in {"tick","health"}:
        config=scheduler.Config.read(args.config)
        return scheduler.tick(args.db,config) if action=="tick" else scheduler.health(args.db,config,now)
    left=_daily(args.db,args.series,cutoff,args.first,args.last)
    context={"as_of":memory.instant(cutoff),"vintage_mode":"retrospective_as_of","series":args.series}
    if action=="association":
        right=_daily(args.db,args.right,cutoff,args.first,args.last)
        return analysis.lead_lag(left,right,args.lag)|context|{"right_series":args.right}
    if action=="moves":
        return _moves(args,cutoff,left)|context
    if action=="scenarios":
        return analysis.analogues(left,args.anchor,window=args.window)|context
    return {"observed_returns":len(left),"rolling":analysis.rolling_volatility(left,args.window),
            "regimes":analysis.regime_changes(left,args.window)}|context
