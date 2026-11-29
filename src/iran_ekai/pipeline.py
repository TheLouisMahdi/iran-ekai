"""A bounded World Development Indicators adapter with auditable SQLite snapshots."""

import hashlib
import json
import logging
import sqlite3
import time
import tomllib
from contextlib import closing
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from http.client import HTTPException
from importlib.resources import files
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .economics import missing_periods
from .timebase import freshness, iso, utc

LOG = logging.getLogger(__name__)
SOURCE = "worldbank-wdi"
INDICATOR = "FP.CPI.TOTL.ZG"
PUBLISHER = "World Bank, World Development Indicators"
LICENSE = "CC BY 4.0"
COUNTRY = "IRN"
HOST = "api.worldbank.org"
ROUTE = f"/v2/country/{COUNTRY}/indicator/{INDICATOR}"
RETRYABLE = {408, 429, 500, 502, 503, 504}


class RetrievalError(Exception):
    pass


class DataError(ValueError):
    pass


@dataclass(frozen=True)
class Settings:
    timeout_seconds: int
    attempts: int
    retry_backoff_seconds: float
    max_bytes: int
    annual_max_age_days: int

    @classmethod
    def read(cls, path: Path | None = None):
        defaults = files("iran_ekai").joinpath("defaults.toml")
        document = tomllib.loads((path or defaults).read_text(encoding="utf-8"))
        if set(document) != {"pipeline"} or not isinstance(document["pipeline"], dict):
            raise ValueError("expected one [pipeline] table")
        result = cls(**document["pipeline"])
        for key, limit in {"timeout_seconds": 60, "attempts": 5,
                           "max_bytes": 2097152, "annual_max_age_days": 3660}.items():
            value = getattr(result, key)
            if type(value) is not int or not 1 <= value <= limit:
                raise ValueError(f"invalid {key}")
        backoff = result.retry_backoff_seconds
        if type(backoff) not in {int, float} or not 0 <= backoff <= 30:
            raise ValueError("invalid retry_backoff_seconds")
        return result


def request_url(start_year: int, end_year: int) -> str:
    if not 1960 <= start_year <= end_year < 9999 or end_year - start_year >= 100:
        raise ValueError("years must be ordered, >=1960 and span at most 100 periods")
    query = urlencode({"format": "json", "date": f"{start_year}:{end_year}", "per_page": 100})
    return f"https://{HOST}{ROUTE}?{query}"


class RejectRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url: str, settings: Settings, *, opener=None, sleep=time.sleep) -> bytes:
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc != HOST or parsed.path != ROUTE or parsed.fragment:
        raise RetrievalError("source is outside the approved HTTPS route")
    return fetch_exact(url, settings, ("application/json",), opener=opener, sleep=sleep)


def fetch_exact(url: str, settings: Settings, media_types: tuple[str, ...], *,
                opener=None, sleep=time.sleep) -> bytes:
    """Fetch an adapter-validated fixed HTTPS URL. Redirects are always refused."""
    opener = opener or build_opener(RejectRedirect())
    request = Request(url, headers={"Accept": ", ".join(media_types), "User-Agent": "iran-ekai/0.1"})
    for attempt in range(1, settings.attempts + 1):
        retry_after = 0
        try:
            with opener.open(request, timeout=settings.timeout_seconds) as response:
                if response.headers.get_content_type() not in media_types:
                    raise RetrievalError("publisher returned an unexpected media type")
                body = response.read(settings.max_bytes + 1)
                if len(body) > settings.max_bytes:
                    raise RetrievalError("publisher response exceeds max_bytes")
                return body
        except HTTPError as exc:
            failure = f"HTTP {exc.code}"
            wait = exc.headers.get("Retry-After", "") if exc.headers is not None else ""
            exc.close()
            if exc.code not in RETRYABLE:
                raise RetrievalError(failure) from exc
            if wait:
                if not wait.isascii() or not wait.isdecimal() or len(wait) > 2 or int(wait) > 30:
                    raise RetrievalError(f"{failure}; publisher retry window exceeds inline policy") from exc
                retry_after = int(wait)
        except (URLError, OSError, HTTPException) as exc:
            failure = f"transport failure ({type(exc).__name__})"
        if attempt < settings.attempts:
            LOG.warning("%s; retry %d/%d", failure, attempt, settings.attempts - 1)
            sleep(max(retry_after, min(30, settings.retry_backoff_seconds * 2 ** (attempt - 1))))
    raise RetrievalError(f"{failure}; attempts exhausted")


def _invalid_constant(name: str):
    raise DataError(f"invalid numeric token {name}")


def normalize(raw: bytes, *, start_year: int, end_year: int, retrieved_at: datetime, url: str):
    try:
        response = json.loads(raw, parse_float=Decimal, parse_constant=_invalid_constant)
        if not isinstance(response, list) or len(response) != 2:
            raise DataError("expected WDI metadata and rows")
        meta, entries = response
        if (not isinstance(meta, dict) or meta["sourceid"] != "2"
                or type(meta["page"]) is not int or meta["page"] != 1
                or type(meta["pages"]) is not int or meta["pages"] != 1
                or not isinstance(entries, list) or type(meta["total"]) is not int
                or meta["total"] != len(entries)):
            raise DataError("unexpected WDI page or dataset")
        revision = date.fromisoformat(meta["lastupdated"]).isoformat()
        if date.fromisoformat(revision) > utc(retrieved_at).date():
            raise DataError("WDI revision is in the future")
        expected = {str(year) for year in range(start_year, end_year + 1)}
        values = {}
        for row in entries:
            year = row["date"]
            if (row["indicator"]["id"] != INDICATOR or row["countryiso3code"] != COUNTRY
                    or row.get("unit") not in ("", None, "%")
                    or not isinstance(year, str) or year not in expected
                    or int(year) in values):
                raise DataError("unexpected indicator, country, unit or period")
            value = row["value"]
            if value is not None and (
                type(value) not in {Decimal, int} or not Decimal(value).is_finite()
                or abs(Decimal(value)) > 1_000_000 or Decimal(value).as_tuple().exponent < -40
            ):
                raise DataError("unexpected numeric value")
            values[int(year)] = None if value is None else format(value, "f") if isinstance(value, Decimal) else str(value)
    except (KeyError, TypeError, ValueError, ArithmeticError, RecursionError) as exc:
        if isinstance(exc, DataError):
            raise
        raise DataError("malformed WDI payload") from exc
    if not any(value is not None for value in values.values()):
        raise DataError("WDI returned no usable values")

    digest = hashlib.sha256(raw).hexdigest()
    observed = iso(retrieved_at)
    citation_id = f"wdi:{digest}:citation"
    citation = {
        "schema_version": 1, "id": citation_id, "kind": "source_citation",
        "payload": {
            "source_id": SOURCE, "publisher": PUBLISHER, "url": url,
            "locator": f"{COUNTRY}/{INDICATOR}, WDI revision {revision}",
            "retrieved_at": observed, "content_sha256": digest, "license": LICENSE,
        },
    }
    records = []
    for year, value in sorted(values.items()):
        records.append({
            "schema_version": 1, "id": f"wdi:{digest}:{year}", "kind": "economic_observation",
            "payload": {
                "metric_id": INDICATOR, "geography": COUNTRY,
                "period_start": f"{year}-01-01", "period_end": f"{year}-12-31",
                "unit": "percent", "value": value, "availability_status": "latest_only",
                "missing_reason": None if value is not None else "publisher_null",
                "available_at": None, "revision": revision, "source_id": SOURCE,
                "retrieved_at": observed, "citations": [citation_id],
            },
        })
    return digest, revision, values, [citation, *records]


def persist(db: Path, *, digest: str, raw: bytes, url: str, observed: str, records: list,
            context: dict | None = None) -> int:
    with closing(sqlite3.connect(db, timeout=10)) as connection, connection:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("""CREATE TABLE IF NOT EXISTS snapshot (
            sha256 TEXT PRIMARY KEY, raw BLOB NOT NULL, first_retrieved_at TEXT NOT NULL
        )""")
        connection.execute("""CREATE TABLE IF NOT EXISTS canonical_record (
            record_id TEXT PRIMARY KEY, sha256 TEXT NOT NULL REFERENCES snapshot(sha256),
            canonical_json TEXT NOT NULL
        )""")
        connection.execute("""CREATE TABLE IF NOT EXISTS collection_run (
            id INTEGER PRIMARY KEY, sha256 TEXT NOT NULL REFERENCES snapshot(sha256),
            url TEXT NOT NULL, retrieved_at TEXT NOT NULL
        )""")
        connection.execute("INSERT INTO snapshot VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                           (digest, raw, observed))
        if connection.execute("SELECT raw FROM snapshot WHERE sha256=?", (digest,)).fetchone()[0] != raw:
            raise sqlite3.IntegrityError("snapshot checksum collision")
        connection.executemany("INSERT INTO canonical_record VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                               [(r["id"], digest, json.dumps(r, sort_keys=True)) for r in records])
        run = connection.execute("INSERT INTO collection_run (sha256,url,retrieved_at) VALUES (?,?,?)",
                                 (digest, url, observed))
        if context is not None:
            connection.execute("""CREATE TABLE IF NOT EXISTS domestic_context (
                run_id INTEGER PRIMARY KEY REFERENCES collection_run(id), context_json TEXT NOT NULL
            )""")
            connection.execute("INSERT INTO domestic_context VALUES (?,?)",
                               (run.lastrowid, json.dumps(context, sort_keys=True, ensure_ascii=False)))
        return run.lastrowid


def collect(db: Path, settings: Settings, start_year: int, end_year: int, *,
            fetcher=fetch, clock=lambda: datetime.now(UTC)) -> dict:
    url = request_url(start_year, end_year)
    LOG.info("collect source=%s indicator=%s years=%s:%s", SOURCE, INDICATOR, start_year, end_year)
    raw = fetcher(url, settings)
    now = utc(clock())
    digest, revision, values, records = normalize(
        raw, start_year=start_year, end_year=end_year, retrieved_at=now, url=url)
    latest = max(year for year, value in values.items() if value is not None)
    previous = values.get(latest - 1)
    latest_value = values[latest]
    run_id = persist(db, digest=digest, raw=raw, url=url, observed=iso(now), records=records)
    LOG.info("persisted run=%d observations=%d revision=%s", run_id, len(values), revision)
    return {
        "status": "persisted", "run_id": run_id, "payload_sha256": digest,
        "source": SOURCE, "publisher": PUBLISHER, "license": LICENSE, "url": url,
        "indicator": INDICATOR, "unit": "percent", "country": COUNTRY,
        "dataset_revision": revision, "retrieved_at": iso(now),
        "missing_years": missing_periods(range(start_year, end_year + 1), values),
        "observations": len(values),
        "latest": {"year": latest, "value": latest_value},
        "freshness": {
            "basis": "annual_period_end_utc",
            "state": freshness(datetime(latest, 12, 31, tzinfo=UTC), now, timedelta(days=settings.annual_max_age_days)),
            "max_age_days": settings.annual_max_age_days,
        },
        "availability_status": "latest_only",
        "change_from_previous_year_pp": (
            None if previous is None else format(Decimal(latest_value) - Decimal(previous), "f")),
    }
