"""Fixed-route research discovery and offline, cutoff-aware evidence retrieval."""

import argparse
import hashlib
import json
import re
import sqlite3
import unicodedata
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import quote, urlencode

from .memory import instant
from .persian import text as persian_text
from .pipeline import RetrievalError, Settings, fetch_exact
from .timebase import utc

SOURCE = "crossref-works"
ENDPOINT = "https://api.crossref.org/v1/works"
TOPICS = {
    "inflation-en": "Iran inflation",
    "inflation-fa": "ایران تورم",
    "currency-en": "Iran exchange rate",
    "currency-fa": "ایران نرخ ارز",
}
IRAN_TERMS = {"iran", "iranian", "ایران", "ایرانی"}
GROUPS = (
    {"inflation", "cpi", "تورم"},
    {"exchange", "currency", "forex", "ارز"},
    {"rial", "irr", "ریال"},
    {"toman", "تومان"},
    {"usdt", "tether", "تتر"},
    {"gold", "طلا"},
    {"sanction", "sanctions", "تحریم"},
    {"budget", "fiscal", "بودجه"},
    {"monetary", "پولی"},
    {"oil", "energy", "نفت", "انرژی"},
)
TRANSPORT = Settings(timeout_seconds=8, attempts=1, retry_backoff_seconds=0,
                     max_bytes=200_000, annual_max_age_days=730)
PAGE_SIZE = 12
MAX_REVISIONS = 2_000
MIN_GLOBAL_INTERVAL = timedelta(seconds=60)
MIN_TOPIC_INTERVAL = timedelta(hours=6)
DOI = re.compile(r"10\.[0-9]{4,9}/[-a-z0-9._;()/:+]{1,180}", re.IGNORECASE | re.ASCII)
LANGUAGE = re.compile(r"[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}", re.ASCII)
SCHEMA = """
CREATE TABLE IF NOT EXISTS research_poll (
    started_at TEXT PRIMARY KEY,
    topic TEXT NOT NULL,
    available_at TEXT,
    status TEXT NOT NULL CHECK(status IN ('started','stored','failed')),
    digest TEXT,
    accepted INTEGER,
    inserted INTEGER,
    detail TEXT
);
CREATE INDEX IF NOT EXISTS research_topic_clock ON research_poll(topic, started_at);
CREATE TABLE IF NOT EXISTS research_work (
    doi TEXT NOT NULL,
    available_at TEXT NOT NULL,
    title TEXT NOT NULL,
    language TEXT,
    publication_year INTEGER,
    poll TEXT NOT NULL REFERENCES research_poll(started_at),
    PRIMARY KEY(doi, available_at)
);
"""


def request_url(topic: str) -> str:
    query = urlencode({
        "query.bibliographic": TOPICS[topic],
        "rows": PAGE_SIZE,
        "select": "DOI,title,published",
        "filter": "type:journal-article",
    })
    return f"{ENDPOINT}?{query}"


def _title(value: str) -> str:
    # Keep the original script. Drop hidden control and bidi override characters.
    cleaned = "".join(
        " " if char.isspace() else char for char in value
        if char.isspace() or char == "\u200c" or not unicodedata.category(char).startswith("C")
    )
    return " ".join(cleaned.split())


def _tokens(value: str) -> set[str]:
    normalized = persian_text(value).casefold()
    normalized = "".join(
        char for char in unicodedata.normalize("NFD", normalized)
        if unicodedata.category(char) != "Mn" and char != "ـ"
    )
    return set(re.findall(r"[^\W_]+", normalized))


def parse_metadata(raw: bytes) -> tuple[list[tuple], int]:
    """Return accepted DOI metadata and the count of excluded rows."""
    try:
        envelope = json.loads(raw)
        items = envelope["message"]["items"]
        if (envelope["status"] != "ok" or envelope["message-type"] != "work-list"
                or not isinstance(items, list) or len(items) > PAGE_SIZE):
            raise ValueError("invalid Crossref work-list")
    except (KeyError, TypeError, UnicodeError, ValueError, RecursionError) as exc:
        raise ValueError("invalid Crossref work-list") from exc
    found, structurally_valid = {}, 0
    for item in items:
        if not isinstance(item, dict):
            continue
        doi, titles = item.get("DOI"), item.get("title")
        if (not isinstance(doi, str) or not DOI.fullmatch(doi) or not isinstance(titles, list)
                or not titles or not isinstance(titles[0], str) or len(titles[0]) > 700):
            continue
        doi, title = doi.lower(), _title(titles[0])
        if not title or doi.split("/", 1)[1] in {".", ".."}:
            continue
        structurally_valid += 1
        if not _tokens(title) & IRAN_TERMS:
            continue
        language = item.get("language")
        language = language.lower() if isinstance(language, str) and LANGUAGE.fullmatch(language.lower()) else None
        published = item.get("published")
        dates = published.get("date-parts") if isinstance(published, dict) else None
        year = dates[0][0] if (isinstance(dates, list) and dates and isinstance(dates[0], list)
                               and dates[0] and type(dates[0][0]) is int) else None
        found.setdefault(doi, (doi, title, language, year if year and 1000 <= year <= 9999 else None))
    if items and not structurally_valid:
        raise ValueError("Crossref work-list contains no usable bibliographic metadata")
    return list(found.values()), len(items) - len(found)


def _reserve(db: Path, topic: str, now: datetime) -> dict | None:
    with closing(sqlite3.connect(db, timeout=5)) as connection:
        connection.executescript(SCHEMA)
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            last = connection.execute("SELECT MAX(started_at) FROM research_poll").fetchone()[0]
            previous = connection.execute(
                "SELECT MAX(started_at) FROM research_poll WHERE topic=?", (topic,)
            ).fetchone()[0]
            next_at = max(
                utc(last) + MIN_GLOBAL_INTERVAL if last else now,
                utc(previous) + MIN_TOPIC_INTERVAL if previous else now,
            )
            if now < next_at:
                return {"status": "deferred", "reason": "polling_budget", "next_at": instant(next_at)}
            if connection.execute("SELECT COUNT(*) FROM research_work").fetchone()[0] >= MAX_REVISIONS:
                return {"status": "deferred", "reason": "index_capacity"}
            connection.execute(
                "INSERT INTO research_poll(started_at, topic, status) VALUES (?, ?, 'started')",
                (instant(now), topic),
            )
    return None


def _finish(db: Path, started: str, seen: str, digest: str | None, rows: list[tuple],
            error: str | None) -> int:
    with closing(sqlite3.connect(db, timeout=5)) as connection:
        connection.execute("PRAGMA foreign_keys=ON")
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            remaining = MAX_REVISIONS - connection.execute("SELECT COUNT(*) FROM research_work").fetchone()[0]
            inserted = 0
            for doi, title, language, year in rows:
                recent = connection.execute(
                    """SELECT title, language, publication_year, available_at FROM research_work
                       WHERE doi=? ORDER BY available_at DESC LIMIT 1""", (doi,),
                ).fetchone()
                if recent and (recent[:3] == (title, language, year) or recent[3] >= seen):
                    continue
                if inserted == remaining:
                    break
                connection.execute("INSERT INTO research_work VALUES (?, ?, ?, ?, ?, ?)",
                                   (doi, seen, title, language, year, started))
                inserted += 1
            connection.execute(
                """UPDATE research_poll SET available_at=?, status=?, digest=?, accepted=?, inserted=?, detail=?
                   WHERE started_at=?""",
                (seen, "failed" if error else "stored", digest, len(rows), inserted, error, started),
            )
    return inserted


def watch(db: Path, topic: str, *, fetch=fetch_exact, clock=lambda: datetime.now(UTC)) -> dict:
    """Make one no-auth metadata request after a persistent, cross-process budget check."""
    if topic not in TOPICS:
        raise ValueError("unknown research topic")
    url = request_url(topic)
    start = utc(clock())
    scope = {"source_id": SOURCE, "topic": topic, "url": url}
    if deferred := _reserve(db, topic, start):
        return scope | deferred
    digest, rows, skipped, error = None, [], 0, None
    try:
        raw = fetch(url, TRANSPORT, ("application/json",))
        digest = hashlib.sha256(raw).hexdigest()
        rows, skipped = parse_metadata(raw)
    except (RetrievalError, ValueError) as exc:
        error = str(exc)
    seen = instant(max(start, utc(clock())))
    inserted = _finish(db, instant(start), seen, digest, rows, error)
    if error:
        return scope | {"status": "failed", "retrieved_at": seen, "detail": error, "sha256": digest}
    return scope | {"status": "stored", "retrieved_at": seen, "accepted": len(rows),
                    "skipped": skipped, "inserted": inserted, "sha256": digest}


def _study(doi, title, language, year, seen, topic, digest):
    prefix, suffix = doi.split("/", 1)
    return {
        "id": doi, "title": title, "language": language, "publication_year": year,
        "available_at": seen, "kind": "research_metadata", "source_id": SOURCE,
        "verification": "discovery_candidate", "url": f"https://doi.org/{prefix}/{quote(suffix, safe='')}",
        "capture_sha256": digest, "acquisition_url": request_url(topic),
    }


def _load_candidates(connection, cutoff):
    tables = {row[0] for row in connection.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('research_work','memory_event')"
    )}
    if "research_work" in tables:
        studies = connection.execute("""
            SELECT r.doi, r.title, r.language, r.publication_year, r.available_at, p.topic, p.digest
            FROM (SELECT *, ROW_NUMBER() OVER(PARTITION BY doi ORDER BY available_at DESC) AS position
                  FROM research_work WHERE available_at<=?) AS r
            JOIN research_poll AS p ON p.started_at=r.poll WHERE r.position=1
        """, (cutoff,))
        for row in studies:
            result = _study(*row)
            yield result, result["title"]
    if "memory_event" in tables:
        events = connection.execute("""
            SELECT known_at, document FROM (
                SELECT known_at, document, ROW_NUMBER() OVER(PARTITION BY id ORDER BY known_at DESC) AS position
                FROM memory_event WHERE known_at<=?
            ) WHERE position=1
        """, (cutoff,))
        for known_at, document in events:
            event = json.loads(document)
            item = {
                "id": event["id"], "title": event["title"], "language": event["language"],
                "available_at": known_at, "kind": "curated_event",
                "verification": event["verification"], "category": event["category"],
                "limitations": event["limitations"], "citations": event["supporting"],
                "contradictory_evidence": event["contradictory"],
            }
            evidence = " ".join(row["statement"] for row in event["supporting"])
            yield item, " ".join([item["title"], event["category"], *event["variables"], evidence])


def search(db: Path, query: str, *, as_of=None, limit: int = 10) -> dict:
    """Search existing evidence without network access or database writes."""
    if not isinstance(query, str) or not 1 <= len(query) <= 160 or type(limit) is not int or not 1 <= limit <= 25:
        raise ValueError("research search requires 1–160 characters and a limit of 1–25")
    terms = _tokens(query)
    if not terms or len(terms) > 16:
        raise ValueError("research search requires 1–16 terms")
    matching_groups = [group for group in GROUPS if group & terms]
    cutoff = instant(as_of if as_of is not None else datetime.now(UTC))
    candidates = []
    if db.is_file():
        with closing(sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True, timeout=5)) as connection:
            for item, body in _load_candidates(connection, cutoff):
                body_terms = _tokens(body)
                score = 2 * len(terms & body_terms) + sum(bool(group & body_terms) for group in matching_groups)
                if score:
                    candidates.append((score, item["available_at"], item["id"], item))
    ordered = sorted(candidates, key=lambda row: row[:3], reverse=True)
    return {"status": "matched" if ordered else "insufficient_evidence", "as_of": cutoff,
            "match_method": "bilingual_bounded_lexical", "results": [row[-1] for row in ordered[:limit]]}


def add_commands(commands):
    parent = commands.add_parser("research", help="Collect approved bibliographic metadata and search local evidence")
    _actions(parent)


def _actions(parser):
    actions = parser.add_subparsers(dest="research_action", required=True)
    poll = actions.add_parser("watch", help="Check one predefined Crossref search topic")
    poll.add_argument("--topic", choices=TOPICS, required=True)
    poll.add_argument("--db", type=Path, required=True)
    find = actions.add_parser("search", help="Search stored evidence without accessing the network")
    find.add_argument("--query", required=True)
    find.add_argument("--db", type=Path, required=True)
    find.add_argument("--as-of")
    find.add_argument("--limit", type=int, default=10)


def run(args):
    if args.research_action == "watch":
        return watch(args.db, args.topic)
    return search(args.db, args.query, as_of=args.as_of, limit=args.limit)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="iran-ekai research")
    _actions(parser)
    try:
        result = run(parser.parse_args(argv))
    except (ValueError, sqlite3.Error, OSError) as exc:
        result = {"status": "failed", "detail": str(exc)}
    print(json.dumps(result, ensure_ascii=False))
    return 2 if result["status"] == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
