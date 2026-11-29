"""Versioned observation/event storage with integral point-in-time selection."""

import hashlib
import json
import sqlite3
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Iterable

from .timebase import utc

SCHEMA = """
CREATE TABLE IF NOT EXISTS memory_series (
    id TEXT PRIMARY KEY, definition TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memory_batch (
    id INTEGER PRIMARY KEY, source TEXT NOT NULL, url TEXT NOT NULL,
    received TEXT NOT NULL, digest TEXT NOT NULL, raw BLOB,
    UNIQUE(source, url, digest)
);
CREATE TABLE IF NOT EXISTS memory_observation (
    revision INTEGER PRIMARY KEY,
    series TEXT NOT NULL REFERENCES memory_series(id),
    period TEXT NOT NULL, period_start TEXT NOT NULL, period_end TEXT NOT NULL,
    known_at TEXT NOT NULL, value TEXT, detail TEXT NOT NULL,
    batch INTEGER NOT NULL REFERENCES memory_batch(id),
    UNIQUE(series, period, known_at)
);
CREATE INDEX IF NOT EXISTS memory_series_vintage
    ON memory_observation(series, period, known_at DESC);
CREATE TABLE IF NOT EXISTS memory_event (
    revision INTEGER PRIMARY KEY, id TEXT NOT NULL, known_at TEXT NOT NULL,
    evidence_digest TEXT NOT NULL, document TEXT NOT NULL,
    UNIQUE(id, known_at)
);
CREATE INDEX IF NOT EXISTS memory_event_vintage ON memory_event(id, known_at DESC);
"""


def packed(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def instant(value) -> str:
    """Fixed-width, lexically sortable UTC clock. Never store a naive instant."""
    return utc(value).isoformat(timespec="microseconds").replace("+00:00", "Z")


def day(value: str) -> date:
    result = date.fromisoformat(value)
    if result.isoformat() != value:
        raise ValueError("period must be ISO YYYY-MM-DD")
    return result


def amount(value) -> str:
    if isinstance(value, bool) or not isinstance(value, (str, int, Decimal)):
        raise ValueError("use an exact decimal string, Decimal or integer")
    number = Decimal(value)
    if not number.is_finite() or abs(number) > 10**24 or number.as_tuple().exponent < -40:
        raise ValueError("amount outside supported precision")
    if not number:
        return "0"
    rendered = format(number, "f")
    return rendered.rstrip("0").rstrip(".") if "." in rendered else rendered


@dataclass(frozen=True)
class Series:
    id: str
    source: str
    variable: str
    unit: str
    frequency: str
    regime: str
    classification: str
    methodology: str
    attribution: str
    rights: str


@dataclass(frozen=True)
class Point:
    period: str
    start: str
    end: str
    value: str | Decimal | int | None
    detail: dict | None = None


@contextmanager
def database(path: Path, write: bool = False):
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.executescript(SCHEMA)
        if write:
            connection.execute("BEGIN IMMEDIATE")
        with connection:
            yield connection
    finally:
        connection.close()


def ingest(db: Path, series: Series, points: Iterable[Point], *, source_url: str,
           received_at: datetime | str, raw: bytes, retain_raw: bool = True,
           source_digest: str | None = None) -> dict:
    """Ingest a source vintage. Unknown historical release clocks stay unknown.

    Every value becomes usable only at capture. Equal observations leave their original
    capture intact. Revised values get a separate temporal row.
    """
    seen = instant(received_at)
    checksum = source_digest or hashlib.sha256(raw).hexdigest()
    if len(checksum) != 64 or any(c not in "0123456789abcdef" for c in checksum):
        raise ValueError("invalid source SHA-256")
    if not source_url.startswith("https://"):
        raise ValueError("expected an attributed HTTPS source")
    if source_digest and retain_raw and hashlib.sha256(raw).hexdigest() != source_digest:
        raise ValueError("source bytes do not match their digest")
    if not all(asdict(series).values()) or series.frequency not in {"daily", "monthly", "annual", "irregular"}:
        raise ValueError("invalid series definition")

    normalized = {}
    for point in points:
        day(point.period)
        start, end = instant(point.start), instant(point.end)
        if end <= start or end > seen:
            raise ValueError("invalid or unfinished observation period")
        if point.period in normalized:
            raise ValueError("duplicate period in source batch")
        normalized[point.period] = (start, end, None if point.value is None else amount(point.value),
                                    packed(point.detail or {}))
    with database(db, write=True) as c:
        definition = packed(asdict(series))
        c.execute("INSERT INTO memory_series VALUES (?,?) ON CONFLICT DO NOTHING", (series.id, definition))
        before = c.execute("SELECT definition FROM memory_series WHERE id=?", (series.id,)).fetchone()[0]
        if before != definition:
            raise ValueError("series definition changed. Use a distinct series ID for incompatible methodology.")
        # A response can legitimately revert to an older checksum. Retain each observed revision.
        c.execute("""INSERT INTO memory_batch(source,url,received,digest,raw) VALUES (?,?,?,?,?)
                     ON CONFLICT DO NOTHING""",
                  (series.source, source_url, seen, checksum, raw if retain_raw else None))
        batch = c.execute("""SELECT id FROM memory_batch WHERE source=? AND url=? AND digest=?""",
                          (series.source, source_url, checksum)).fetchone()[0]
        latest_clock = c.execute("SELECT MAX(known_at) FROM memory_observation WHERE series=?", (series.id,)).fetchone()[0]
        latest = {r["period"]: r for r in c.execute("""
            SELECT period,period_start,period_end,value,detail FROM (
              SELECT *, ROW_NUMBER() OVER(PARTITION BY period ORDER BY known_at DESC) AS rn
              FROM memory_observation WHERE series=?
            ) WHERE rn=1
        """, (series.id,))}
        replayed = {r["period"]:r for r in c.execute("""
            SELECT period,period_start,period_end,value,detail FROM memory_observation
            WHERE series=? AND known_at=?
        """,(series.id,seen))} if latest_clock and seen<=latest_clock else {}
        inserts, corrections = [], 0
        for period, (start, end, value, detail) in normalized.items():
            old = latest.get(period)
            prior = replayed.get(period)
            if prior and (prior["period_start"],prior["period_end"],prior["value"],prior["detail"]) == (start,end,value,detail):
                continue
            if old and (old["period_start"], old["period_end"], old["value"], old["detail"]) == (start,end,value,detail):
                continue
            if old and (old["period_start"], old["period_end"]) != (start,end):
                raise ValueError("source changed the period boundary within a series")
            if latest_clock and seen < latest_clock:
                raise ValueError("backdated capture would rewrite memory history")
            corrections += old is not None
            inserts.append((series.id, period, start, end, seen, value, detail, batch))
        c.executemany("""INSERT INTO memory_observation
            (series,period,period_start,period_end,known_at,value,detail,batch) VALUES (?,?,?,?,?,?,?,?)
        """, inserts)
    return {"series": series.id, "rows": len(normalized), "inserted": len(inserts),
            "revisions": corrections, "unchanged": len(normalized)-len(inserts),
            "first": min(normalized,default=None), "last": max(normalized,default=None),
            "retrieved_at": seen, "sha256": checksum, "url": source_url}


def observations(db: Path, series: str, as_of, *, first="0001-01-01", last="9999-12-31") -> list[dict]:
    """Latest revision of each period with completed period and capture at cutoff."""
    cutoff = instant(as_of)
    if day(first) > day(last):
        raise ValueError("query interval is reversed")
    with database(db) as c:
        rows = c.execute("""
        SELECT period,period_start,period_end,known_at,value,detail,url,digest
        FROM (
          SELECT o.*,b.url,b.digest, ROW_NUMBER() OVER(PARTITION BY period ORDER BY known_at DESC) AS rn
          FROM memory_observation o JOIN memory_batch b ON b.id=o.batch
          WHERE series=? AND known_at<=? AND period_end<=? AND period BETWEEN ? AND ?
        ) WHERE rn=1 ORDER BY period
        """, (series, cutoff, cutoff, first, last))
        return [dict(r) | {"detail": json.loads(r["detail"])} for r in rows]


def definitions(db: Path) -> list[dict]:
    with database(db) as c:
        return [json.loads(row[0]) for row in c.execute("SELECT definition FROM memory_series ORDER BY id")]
