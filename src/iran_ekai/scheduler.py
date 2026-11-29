"""One-shot scheduler with SQLite leasing, retry state, quotas and incremental windows."""

import json
import logging
import tomllib
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from . import history
from .memory import database, day, instant, packed
from .pipeline import Settings
from .timebase import utc

LOG=logging.getLogger(__name__)
SCHEMA="""
CREATE TABLE IF NOT EXISTS memory_job (
    job TEXT PRIMARY KEY, next_due TEXT NOT NULL, last_success TEXT, last_attempt TEXT,
    lease TEXT, lease_until TEXT, cursor TEXT, last_period TEXT, failures INTEGER NOT NULL DEFAULT 0,
    result TEXT
);
CREATE TABLE IF NOT EXISTS memory_job_log (
    id INTEGER PRIMARY KEY, job TEXT NOT NULL, host_group TEXT NOT NULL,
    attempted TEXT NOT NULL, token TEXT UNIQUE NOT NULL, result TEXT
);
CREATE INDEX IF NOT EXISTS memory_job_quota ON memory_job_log(host_group,attempted);
"""
HOSTS={job: ("nerkhara" if job in history.GOOD_SERIES else
              "worldbank" if job in {"global-gold","pink-brent"} else job) for job in history.JOBS}


@dataclass(frozen=True)
class Job:
    source: str
    interval_seconds: int
    max_age_days: int
    start: str | None = None
    backfill_interval_seconds: int = 60
    window_days: int = 365


@dataclass(frozen=True)
class Config:
    jobs: tuple[Job,...]
    daily_requests_per_host: int
    max_jobs_per_tick: int
    retry_seconds: int
    lease_seconds: int

    @classmethod
    def read(cls, path: Path):
        with path.open("rb") as stream:
            cfg=tomllib.load(stream)
        result=cls(tuple(Job(**x) for x in cfg.pop("jobs")),**cfg)
        names=[j.source for j in result.jobs]
        if not names or len(names)!=len(set(names)) or any(n not in HOSTS for n in names):
            raise ValueError("scheduler source must be unique and allowed")
        for key,minimum,maximum in (
            ("daily_requests_per_host",1,60),("max_jobs_per_tick",1,10),
            ("retry_seconds",30,86400),("lease_seconds",90,3600)):
            _range(getattr(result,key),minimum,maximum,key)
        for item in result.jobs:
            _range(item.interval_seconds,60,2592000,"interval_seconds")
            _range(item.max_age_days,1,3660,"max_age_days")
            _range(item.backfill_interval_seconds,60,86400,"backfill_interval_seconds")
            _range(item.window_days,1,366,"window_days")
            if (item.source=="wallex-usdt")!=(item.start is not None):
                raise ValueError("only Wallex requires a backfill start date")
            if item.start:
                day(item.start)
        return result


def _range(value,lo,hi,name):
    if type(value) is not int or not lo<=value<=hi:
        raise ValueError(f"invalid scheduler {name}")


def _init(db):
    with database(db) as c:
        c.executescript(SCHEMA)


def _claim(db,job,cfg,now):
    text=instant(now)
    with database(db,write=True) as c:
        c.execute("INSERT INTO memory_job(job,next_due) VALUES (?,?) ON CONFLICT DO NOTHING",(job.source,text))
        row=c.execute("SELECT * FROM memory_job WHERE job=?",(job.source,)).fetchone()
        if row["next_due"]>text or (row["lease_until"] and row["lease_until"]>text):
            return None,"not_due_or_leased"
        midnight=instant(datetime.combine(now.date(),datetime.min.time(),tzinfo=UTC))
        host=HOSTS[job.source]
        counted=c.execute("SELECT count(*) FROM memory_job_log WHERE host_group=? AND attempted>=?",
                          (host,midnight)).fetchone()[0]
        if counted>=cfg.daily_requests_per_host:
            return None,"daily_quota"
        token=uuid4().hex
        lease=instant(now+timedelta(seconds=cfg.lease_seconds))
        c.execute("UPDATE memory_job SET lease=?,lease_until=?,last_attempt=? WHERE job=?",
                  (token,lease,text,job.source))
        c.execute("INSERT INTO memory_job_log(job,host_group,attempted,token) VALUES (?,?,?,?)",
                  (job.source,host,text,token))
        return (token,dict(row)),None


def _window(job,previous,now):
    if not job.start:
        return {}
    yesterday=now.date()-timedelta(days=1)
    if day(job.start)>yesterday:
        raise ValueError("backfill start must be a completed UTC day")
    cursor=previous["cursor"]
    # Recheck up to two dates once caught up, allowing publisher corrections.
    if not cursor:
        start=day(job.start)
    elif day(cursor)<yesterday:
        start=max(day(job.start),day(cursor)+timedelta(days=1))
    else:
        start=max(day(job.start),yesterday-timedelta(days=min(1,job.window_days-1)))
    stop=min(yesterday,start+timedelta(days=job.window_days-1))
    return {"first":start.isoformat(),"last":stop.isoformat()}


def _finish(db,job,cfg,token,previous,result,window,t):
    failure=result.get("status")!="stored"
    count=previous["failures"]+1 if failure else 0
    if failure:
        seconds=min(job.interval_seconds,cfg.retry_seconds*2**min(count-1,10))
        if "HTTP 429" in result["error"]:
            seconds=max(job.interval_seconds,3600)
    else:
        seconds=(job.backfill_interval_seconds if window and
                 day(window["last"])<t.date()-timedelta(days=1) else job.interval_seconds)
        if window:
            result["requested_calendar_days"]=(day(window["last"])-day(window["first"])).days+1
            result["missing_requested_days"]=result["requested_calendar_days"]-result["rows"]
    due=instant(t+timedelta(seconds=seconds))
    recorded=packed(result)
    with database(db,write=True) as c:
        update=c.execute("""UPDATE memory_job SET next_due=?,last_success=?,lease=NULL,lease_until=NULL,
               cursor=?,last_period=?,failures=?,result=? WHERE job=? AND lease=?""",
            (due,previous["last_success"] if failure else instant(t),
             previous["cursor"] if failure else (window.get("last") or previous["cursor"]),
             previous["last_period"] if failure else max(filter(None,(previous["last_period"],result.get("last"))),default=None),
             count,recorded,job.source,token)).rowcount
        c.execute("UPDATE memory_job_log SET result=? WHERE token=?",
                  (recorded if update else packed({"status":"lease_lost","attempt_result":result}),token))
    return result|{"job":job.source,"next_due":due if update else None,"lease_lost":not bool(update)}


def tick(db,config: Config,*,collector=history.collect,clock=lambda: datetime.now(UTC)):
    _init(db)
    outcomes=[]
    attempts=0
    settings=replace(Settings.read(),attempts=1)
    for job in config.jobs:
        if attempts>=config.max_jobs_per_tick:
            break
        now=utc(clock())
        claim,reason=_claim(db,job,config,now)
        if not claim:
            outcomes.append({"job":job.source,"status":"skipped","reason":reason})
            continue
        attempts+=1
        token,previous=claim
        window={}
        try:
            window=_window(job,previous,now)
            result=collector(db,job.source,settings=settings,**window)
        except Exception as exc:
            result={"status":"failed","error":str(exc),"class":type(exc).__name__}
        finished=_finish(db,job,config,token,previous,result,window,utc(clock()))
        LOG.info("%s",packed(finished))
        outcomes.append(finished)
    return {"status":"tick_complete","attempted":attempts,"jobs":outcomes}


def health(db,config: Config,now):
    _init(db)
    t=utc(now)
    info=[]
    with database(db) as c:
        for job in config.jobs:
            row=c.execute("SELECT * FROM memory_job WHERE job=?",(job.source,)).fetchone()
            item=dict(row) if row else {"job":job.source}
            period=item.get("last_period")
            age=(t.date()-day(period)).days if period else None
            item["calendar_age_days"]=age
            item["freshness"]="unknown" if age is None else ("stale" if age>job.max_age_days else "fresh")
            if item.get("result"):
                item["result"]=json.loads(item["result"])
            item.pop("lease",None)
            info.append(item)
    return {"as_of":instant(t),"jobs":info}
