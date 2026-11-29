"""Read-only economic cockpit and a separately authenticated scenario calculator."""

import base64
import binascii
import json
import logging
import os
import re
import secrets
import sqlite3
import time
from collections import deque
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from decimal import DecimalException
from functools import lru_cache
from importlib.resources import files
from pathlib import Path
from threading import Lock
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server

from .economics import decimal, purchasing_power
from .memory import instant
from .research_index import search

ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/assets/main.css": ("main.css", "text/css; charset=utf-8"),
    "/assets/main.js": ("main.js", "application/javascript; charset=utf-8"),
}
PUBLIC_SERIES = ("eia.brent.daily",)
OWNER_POST = {"/api/owner/scenario", "/api/owner/research"}
LOG = logging.getLogger(__name__)
HEADERS = [
    ("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; "
     "connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"),
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "no-referrer"),
    ("Permissions-Policy", "camera=(), microphone=(), geolocation=()"),
    ("Cache-Control", "no-store"),
]


@lru_cache
def asset(name):
    return files("iran_ekai").joinpath("web", name).read_bytes()


def db_rows(db, query, parameters=()):
    """Never create or mutate the analyst database from an HTTP request."""
    if not db.is_file():
        return []
    with closing(sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True, timeout=2)) as connection:
        connection.row_factory = sqlite3.Row
        try:
            return connection.execute(query, parameters).fetchall()
        except sqlite3.OperationalError as error:
            if str(error).startswith("no such table:"):
                return []
            raise


def overview(db, now, owner_tools_enabled):
    captured = now.date()
    stamp = instant(now)
    brent_rows = db_rows(db, """
        SELECT o.period, o.value, o.known_at, b.url, b.digest
        FROM memory_observation o JOIN memory_batch b ON b.id = o.batch
        WHERE o.series = ? AND o.known_at <= ? AND o.value IS NOT NULL
        ORDER BY o.period DESC, o.known_at DESC LIMIT 1
    """, (PUBLIC_SERIES[0], stamp))
    brent = dict(brent_rows[0]) if brent_rows else None
    if brent:
        brent["age_days"] = (captured - date.fromisoformat(brent["period"])).days
    wdi_rows = db_rows(db, """
        SELECT c.canonical_json AS record, r.url, r.retrieved_at
        FROM collection_run r JOIN canonical_record c ON c.sha256 = r.sha256
        WHERE r.id = (SELECT max(id) FROM collection_run
                      WHERE url LIKE 'https://api.worldbank.org/v2/country/IRN/indicator/FP.CPI.TOTL.ZG?%'
                        AND julianday(retrieved_at) <= julianday(?))
          AND json_extract(c.canonical_json, '$.kind') = 'economic_observation'
          AND json_extract(c.canonical_json, '$.payload.value') IS NOT NULL
        ORDER BY json_extract(c.canonical_json, '$.payload.period_end') DESC LIMIT 1
    """, (stamp,))
    wdi = None
    if wdi_rows:
        row = wdi_rows[0]
        value = json.loads(row["record"])["payload"]
        wdi = dict(period=value["period_end"], value=value["value"],
                   age_days=(captured - date.fromisoformat(value["period_end"])).days,
                   retrieved_at=row["retrieved_at"], url=row["url"])
    allowed = allowed_event_digests()
    placeholders = ",".join("?" for _ in allowed)
    events = db_rows(db, f"""
        SELECT e.document, e.known_at FROM memory_event e
        WHERE e.id IN ({placeholders}) AND e.known_at <= ? AND e.revision = (
            SELECT newest.revision FROM memory_event newest
            WHERE newest.id = e.id AND newest.known_at <= ? ORDER BY newest.known_at DESC LIMIT 1
        )
        ORDER BY COALESCE(json_extract(e.document, '$.effective_date'),
                          json_extract(e.document, '$.announced_date')) DESC, e.id LIMIT 12
    """, (*allowed, stamp, stamp))
    # Publish only the project-authored bundled seed. Operator imports stay private.
    public_events = []
    for stored in events:
        record = json.loads(stored["document"])
        if stored_event_digest(record) != allowed.get(record["id"]):
            continue
        public_events.append({
            "title": record["title"],
            "date": record["effective_date"] or record["announced_date"],
            "category": record["category"],
            "language": record["language"],
            "verification": record["verification"],
            "links": [{"name": e["publisher"], "url": e["url"]} for e in record["supporting"][:2]],
        })
    return {"as_of": now.isoformat(), "brent": brent, "wdi": wdi, "events": public_events,
            "owner_tools_enabled": owner_tools_enabled}


@lru_cache
def allowed_event_digests():
    return json.loads(asset("public-events.json"))


def stored_event_digest(record):
    from hashlib import sha256
    from .memory import packed

    return sha256(packed(record).encode("utf-8")).hexdigest()


def market_history(db, now, days):
    cutoff = instant(now)
    first = (now.date() - timedelta(days=days - 1)).isoformat()
    rows = db_rows(db, """
        SELECT period, value, known_at FROM (
            SELECT period, value, known_at,
                   ROW_NUMBER() OVER (PARTITION BY period ORDER BY known_at DESC) AS revision_order
            FROM memory_observation WHERE series = ? AND period >= ? AND known_at <= ?
        ) WHERE revision_order = 1 ORDER BY period
    """, (PUBLIC_SERIES[0], first, cutoff))
    return {"series": PUBLIC_SERIES[0], "unit": "USD/barrel", "from": first,
            "points": [dict(row) for row in rows]}


def scenario(body):
    fields = {"amount", "inflation_percent", "essential_monthly_expenses", "upfront_cost"}
    if not isinstance(body, dict) or set(body) != fields:
        raise ValueError("provide the four scenario inputs")
    if any(not isinstance(x, str) or not re.fullmatch(r"[0-9]{1,15}(?:\.[0-9]{1,4})?", x)
           for x in body.values()):
        raise ValueError("use nonnegative decimal strings without grouping")
    balance, inflation, expenses, upfront = map(decimal, (body["amount"], body["inflation_percent"],
                                                            body["essential_monthly_expenses"], body["upfront_cost"]))
    if inflation > 1000 or upfront > balance:
        raise ValueError("inflation is capped at 1000% and the cost cannot exceed the available balance")
    after = balance - upfront
    money = lambda x: format(x, ".2f")
    return {"classification": "deterministic_scenario", "denomination": "TOMAN",
            "balance_after_cost": money(after),
            "real_balance_no_purchase": money(purchasing_power(balance, 100 + inflation, 100)),
            "real_balance_after_cost": money(purchasing_power(after, 100 + inflation, 100)),
            "months_of_essentials_after_cost": money(after / expenses) if expenses else None}


def forecast_overview(db, now):
    cutoff = instant(now)
    rows = db_rows(db, """
        SELECT f.record, e.record AS evaluation
        FROM forecast_issue f LEFT JOIN forecast_evaluation e ON e.id = f.id AND e.scored_at <= ?
        WHERE f.created_at <= ? ORDER BY f.created_at DESC, f.id LIMIT 30
    """, (cutoff, cutoff))
    return {"records": [{"forecast": json.loads(row["record"]),
                         "evaluation": json.loads(row["evaluation"]) if row["evaluation"] else None}
                        for row in rows]}


class Application:
    def __init__(self, db, *, owner_token=None, loopback=False, clock=None):
        self.db = Path(db)
        self.owner_token = owner_token
        self.loopback = loopback
        self.clock = clock or (lambda: datetime.now(UTC))
        self.auth_failures = deque(maxlen=12)
        self.auth_lock = Lock()
        if owner_token is not None and not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", owner_token):
            raise ValueError("owner token must be a separately generated high-entropy URL-safe value")

    def authorized(self, environ):
        if not self.owner_token:
            return False
        auth = environ.get("HTTP_AUTHORIZATION", "")
        if not auth:
            return False
        with self.auth_lock:
            clock = time.monotonic()
            while self.auth_failures and clock - self.auth_failures[0] > 60:
                self.auth_failures.popleft()
            if len(self.auth_failures) == self.auth_failures.maxlen:
                raise PermissionError("too many authentication failures")
            try:
                supplied = base64.b64decode(auth[6:], validate=True) if auth.startswith("Basic ") and len(auth) <= 256 else b""
            except (ValueError, binascii.Error):
                supplied = b""
            if secrets.compare_digest(supplied, b"owner:" + self.owner_token.encode("ascii")):
                return True
            self.auth_failures.append(clock)
        return False

    def owner_transport(self, environ):
        return environ.get("wsgi.url_scheme") == "https" or (
            self.loopback and environ.get("REMOTE_ADDR") in {"127.0.0.1", "::1"}
        )

    @staticmethod
    def response(start, status, data, kind="application/json; charset=utf-8", extra=()):
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode("utf-8")
        start(status, HEADERS + [("Content-Type", kind), ("Content-Length", str(len(body))), *extra])
        return [body]

    def __call__(self, environ, start):
        def respond(status, data, kind="application/json; charset=utf-8", extra=()):
            return self.response(start, status, data, kind, extra)

        path, method = environ["PATH_INFO"], environ["REQUEST_METHOD"]
        owner_page = path in OWNER_POST or path in {"/owner", "/api/owner/forecasts"}
        expected_method = "POST" if path in OWNER_POST else "GET"
        if method != expected_method:
            return respond("405 Method Not Allowed", {"error": "method_not_allowed"}, extra=[("Allow", expected_method)])
        try:
            if owner_page and not self.owner_token:
                return respond("404 Not Found", {"error": "not_found"})
            if owner_page and not self.owner_transport(environ):
                return respond("403 Forbidden", {"error": "owner_secure_transport_required"})
            if owner_page and not self.authorized(environ):
                return respond("401 Unauthorized", {"error": "owner_authentication_required"},
                               extra=[("WWW-Authenticate", 'Basic realm="iran-ekai owner"')])
            if path == "/owner":
                return respond("200 OK", asset("index.html"), ASSETS["/"][1])
            if path in ASSETS:
                name, kind = ASSETS[path]
                return respond("200 OK", asset(name), kind)
            if path == "/health":
                return respond("200 OK", {"status": "running", "database_present": self.db.is_file()})
            now = self.clock()
            if path == "/api/overview":
                return respond("200 OK", overview(self.db, now, bool(self.owner_token)))
            if path == "/api/market":
                raw_query = environ.get("QUERY_STRING", "")
                if len(raw_query) > 80:
                    raise ValueError("query too long")
                query = parse_qs(raw_query, max_num_fields=1)
                days = query.get("days", ["90"])[0]
                if set(query) - {"days"} or days not in {"30", "90", "365"}:
                    raise ValueError("choose a 30, 90 or 365 day window")
                return respond("200 OK", market_history(self.db, now, int(days)))
            if path == "/api/owner/forecasts":
                return respond("200 OK", forecast_overview(self.db, now))
            if path in OWNER_POST:
                if environ.get("HTTP_X_IRAN_EKAI_REQUEST") != "owner" or environ.get("CONTENT_TYPE") != "application/json":
                    return respond("415 Unsupported Media Type", {"error": "same_origin_json_required"})
                length = int(environ.get("CONTENT_LENGTH") or 0)
                if not 0 < length <= 2048:
                    return respond("413 Payload Too Large", {"error": "invalid_body_size"})
                body = json.loads(environ["wsgi.input"].read(length))
                if path == "/api/owner/scenario":
                    return respond("200 OK", scenario(body))
                if not isinstance(body, dict) or set(body) != {"query"}:
                    raise ValueError("expected one query")
                return respond("200 OK", search(self.db, body["query"], as_of=now))
            return respond("404 Not Found", {"error": "not_found"})
        except PermissionError:
            return respond("429 Too Many Requests", {"error": "authentication_rate_limit"}, extra=[("Retry-After", "60")])
        except (ValueError, DecimalException):
            return respond("400 Bad Request", {"error": "invalid_input"})
        except sqlite3.Error:
            LOG.error("economic data query failed")
            return respond("503 Service Unavailable", {"error": "data_unavailable"})


def add_command(commands):
    command = commands.add_parser("serve", help="Run the verified dashboard on loopback")
    command.add_argument("--db", required=True, type=Path)
    command.add_argument("--port", default=8170, type=int)
    command.set_defaults(serve=True)


def run(args):
    if not 1 <= args.port <= 65535:
        raise ValueError("port is outside the TCP range")
    app = Application(args.db, loopback=True, owner_token=os.environ.get("IRAN_EKAI_OWNER_TOKEN"))
    with make_server("127.0.0.1", args.port, app) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
