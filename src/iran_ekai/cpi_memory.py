"""Bridge explicit Phase 0.1 CPI collection runs into temporal memory."""

import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from .memory import Point, Series, database, day, ingest
from .timebase import utc

SCI = "statistical-center-iran"
MEHR = "mehr-sci-cpi"
WDI = "worldbank-wdi"


def remember_cpi(db, run_id, *, comparative=False):
    with database(db) as c:
        run = c.execute("""SELECT r.url,r.retrieved_at,r.sha256,s.raw
            FROM collection_run r JOIN snapshot s ON s.sha256=r.sha256 WHERE r.id=?""",
                       (run_id,)).fetchone()
        if run is None:
            raise ValueError("unknown Phase 0.1 collection run")
        records=[json.loads(r["canonical_json"]) for r in c.execute("""
           SELECT canonical_json FROM canonical_record WHERE sha256=?""",(run["sha256"],))]
        # Old comparative installations may not have the optional domestic table.
        table=c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='domestic_context'").fetchone()
        ctx=c.execute("SELECT context_json FROM domestic_context WHERE run_id=?",(run_id,)).fetchone() if table else None
    context=json.loads(ctx[0]) if ctx else {}
    recorded={x["record_id"]:x for x in context.get("observations",[])}
    citations={r["id"]:r["payload"] for r in records if r["kind"]=="source_citation"}
    grouped={}
    for r in records:
        if r["kind"]!="economic_observation":
            continue
        p=r["payload"]
        source=p["source_id"]
        if source==WDI and not comparative:
            continue
        if source not in {SCI,MEHR,WDI} or (source!=WDI and r["id"] not in recorded):
            continue
        if source!=WDI and not p["metric_id"].startswith("sci.cpi."):
            continue
        citation=citations[p["citations"][0]]
        if citation["content_sha256"]!=run["sha256"] or citation["url"]!=run["url"]:
            raise ValueError("CPI provenance disagrees with the collection run")
        sid=f"{source}.{p['metric_id']}.{p['geography']}"
        role={SCI:"iranian_primary",MEHR:"iranian_republication",WDI:"comparative_only"}[source]
        bounds=ZoneInfo("Asia/Tehran") if source!=WDI else ZoneInfo("UTC")
        start=datetime.combine(day(p["period_start"]), datetime.min.time(), tzinfo=bounds)
        end=datetime.combine(day(p["period_end"])+timedelta(days=1),datetime.min.time(),tzinfo=bounds)
        detail={"publisher_available_at":p["available_at"],"publisher_revision":p["revision"],
                "source_record":r["id"],"base_year_jalali":context.get("base_year_jalali"),
                "methodology_id":context.get("methodology_id"),"official_source_url":context.get("official_source_url"),
                "official_date_persian":context.get("official_date_persian"),
                "official_date_gregorian":context.get("official_date_gregorian"),
                "secondary_published_at":context.get("secondary_published_at"),
                "period_jalali":recorded.get(r["id"],{}).get("period_jalali")}
        if sid not in grouped:
            method=recorded.get(r["id"],{}).get("method","WDI annual CPI inflation")
            grouped[sid]=(Series(sid,source,"CPI_IR",p["unit"],"annual" if source==WDI else "monthly",
                                 role,role,method,citation["publisher"],citation["license"]),[])
        grouped[sid][1].append(Point(p["period_start"],start,end,p["value"],detail))
    if not grouped:
        raise ValueError("collection run contains no eligible CPI records")
    when=utc(run["retrieved_at"])
    return {"status":"stored","collection_run":run_id,"series":[
        ingest(db,series,points,source_url=run["url"],received_at=when,raw=run["raw"])
        for series,points in grouped.values()]}
