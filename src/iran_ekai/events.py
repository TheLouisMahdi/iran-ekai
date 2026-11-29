"""Curated events. Announcement, effective time and evidence clocks remain separate."""

import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from .memory import database, day, instant, packed
from .timebase import utc

CATEGORIES = {"exchange_restriction", "usdt_suspension", "sanction", "negotiation",
              "central_bank_intervention", "monetary_policy", "budget", "inflation_release",
              "oil_export", "regional_conflict", "regulation"}
AUTHORITIES = {"iranian_primary", "iranian_republication", "international_primary", "independent_reporting"}
STATES = {"primary_announcement_verified", "official_day_verified", "secondary_publication_verified",
          "disputed", "unverified"}


def _evidence(row):
    fields = {"url","publisher","language","authority","observed_at","locator","statement"}
    if not fields <= row.keys() or row["authority"] not in AUTHORITIES:
        raise ValueError("missing or invalid event evidence")
    url=urlsplit(row["url"])
    if url.scheme!="https" or not url.hostname or url.username or url.password:
        raise ValueError("invalid event evidence URL")
    if any(not isinstance(row[x],str) or not row[x].strip() for x in
           ("publisher","language","locator","statement")):
        raise ValueError("event evidence fields must be populated")
    return instant(row["observed_at"])


def validate(event, inspected_at):
    required={"id","category","title","language","time_zone","announced_at","announced_date",
              "effective_at","effective_date","scheduled_effective_at","scheduled_end_at",
              "variables","verification","supporting","contradictory","limitations"}
    if set(event)!=required or not re.fullmatch(r"[a-z0-9-]{4,96}",event["id"]):
        raise ValueError("invalid event fields or ID")
    if (event["category"] not in CATEGORIES or event["verification"] not in STATES
        or not all(isinstance(event[k],str) and event[k].strip() for k in ("title","language","limitations"))):
        raise ValueError("invalid event category, status or text")
    if (not isinstance(event["variables"],list) or not event["variables"]
            or len(set(event["variables"]))!=len(event["variables"])
            or not all(re.fullmatch(r"[A-Z][A-Z0-9_]{1,31}",v) for v in event["variables"])):
        raise ValueError("invalid event variable links")
    if (not isinstance(event["supporting"],list) or not event["supporting"]
            or not isinstance(event["contradictory"],list)):
        raise ValueError("event requires a supporting evidence list and explicit contradictions list")
    primary={"iranian_primary","international_primary"}
    if (event["verification"] in {"primary_announcement_verified","official_day_verified"}
            and not any(item.get("authority") in primary for item in event["supporting"])):
        raise ValueError("primary verification needs primary supporting evidence")
    zone=ZoneInfo(event["time_zone"])
    seen=max(_evidence(e) for e in event["supporting"]+event["contradictory"])
    if seen>instant(inspected_at):
        raise ValueError("event evidence is from the future")
    local_seen=utc(seen).astimezone(zone).date()
    for prefix in ("announced","effective"):
        exact, date_text=event[f"{prefix}_at"],event[f"{prefix}_date"]
        if date_text is not None and day(date_text)>local_seen:
            raise ValueError("event actual or announcement date is in the future")
        if exact and (not date_text or utc(exact).astimezone(zone).date()!=day(date_text)
                      or instant(exact)>seen):
            raise ValueError("event local date and timestamp disagree or are not yet known")
    if not event["announced_date"] and not event["effective_date"]:
        raise ValueError("event requires a dated announcement or occurrence")
    start,end=event["scheduled_effective_at"],event["scheduled_end_at"]
    if start:
        instant(start)
    if end and (not start or instant(end)<=instant(start)):
        raise ValueError("invalid scheduled time interval")
    if event["verification"]=="disputed" and not event["contradictory"]:
        raise ValueError("disputed status needs explicit contradictory evidence")
    return seen


def import_events(db: Path, events: list[dict], inspected_at):
    if not isinstance(events,list) or len(events)>2000 or not events:
        raise ValueError("event input must be a bounded nonempty list")
    checked=[]
    for event in events:
        known=validate(event,inspected_at)
        raw=packed(event)
        checked.append((event["id"],known,hashlib.sha256(raw.encode()).hexdigest(),raw))
    if len({e[0] for e in checked})!=len(checked):
        raise ValueError("duplicate event IDs in one import")
    updated=0
    with database(db,write=True) as c:
        for ename,known,digest,record in checked:
            old=c.execute("""SELECT known_at,evidence_digest FROM memory_event
                          WHERE id=? ORDER BY known_at DESC LIMIT 1""",(ename,)).fetchone()
            if old and digest==old["evidence_digest"]:
                continue
            if old and known<=old["known_at"]:
                raise ValueError("event correction must have a later evidence timestamp")
            c.execute("INSERT INTO memory_event(id,known_at,evidence_digest,document) VALUES (?,?,?,?)",
                      (ename,known,digest,record))
            updated+=1
    return {"status":"stored","events":len(events),"inserted":updated,"unchanged":len(events)-updated}


def timeline(db: Path, as_of, *, variable=None, category=None, first=None, last=None):
    cutoff=instant(as_of)
    if first:
        day(first)
    if last:
        day(last)
    if first and last and first>last:
        raise ValueError("timeline interval is reversed")
    if category is not None and category not in CATEGORIES:
        raise ValueError("unknown event category")
    output=[]
    with database(db) as c:
        rows=c.execute("""SELECT known_at,document FROM (
            SELECT *,ROW_NUMBER() OVER(PARTITION BY id ORDER BY known_at DESC) AS rank
            FROM memory_event WHERE known_at<=?
        ) WHERE rank=1""",(cutoff,))
        for row in rows:
            event=json.loads(row["document"])
            pivot=event["effective_date"] or event["announced_date"]
            if ((first and pivot<first) or (last and pivot>last)
                 or (category and category!=event["category"])
                 or (variable and variable not in event["variables"])):
                continue
            output.append(event | {"known_at":row["known_at"],"timeline_date":pivot,
                                  "timeline_anchor":"effective" if event["effective_date"] else "announcement"})
    return sorted(output,key=lambda e:(e["timeline_date"],e["id"]))
