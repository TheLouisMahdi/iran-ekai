"""Synthetic wire fixtures. Live evidence is collected through the standard CLI."""

import hashlib
import io
import json
import sqlite3
from contextlib import closing
from dataclasses import replace
from datetime import UTC, datetime
from email.message import Message
from http.client import IncompleteRead
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError

from iran_ekai.__main__ import main
from iran_ekai.pipeline import (
    COUNTRY, INDICATOR, DataError, RejectRedirect, RetrievalError,
    Settings, collect, fetch, normalize, request_url,
)

AS_OF = datetime(2026, 11, 29, 9, tzinfo=UTC)


def row(year, value):
    return {"countryiso3code": COUNTRY, "indicator": {"id": INDICATOR},
            "date": str(year), "value": value, "unit": ""}


def fixture(rows):
    return json.dumps([{"page": 1, "pages": 1, "total": len(rows), "sourceid": "2",
                        "lastupdated": "2026-11-11"}, rows]).encode()


def response(content, mime="application/json"):
    r = io.BytesIO(content)
    r.headers = Message()
    r.headers["Content-Type"] = mime
    return r


def http_error(code, retry_after=None):
    headers = Message()
    if retry_after:
        headers["Retry-After"] = retry_after
    return HTTPError(request_url(2021, 2025), code, str(code), headers, io.BytesIO())


class PipelineTests(TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.db = Path(work.name) / "test.sqlite"
        self.settings = Settings.read()

    def run_fixture(self, content):
        return collect(self.db, self.settings, 2021, 2025,
                       fetcher=lambda *_: content, clock=lambda: AS_OF)

    def test_source_url_is_bounded_and_fixed(self):
        url = request_url(2021, 2025)
        self.assertIn("date=2021%3A2025", url)
        for years in [(2025, 2024), (1900, 2025), (1960, 2060)]:
            with self.subTest(years=years), self.assertRaises(ValueError):
                request_url(*years)
        with self.assertRaises(RetrievalError):
            fetch(url.replace("api.worldbank.org", "example.test"), self.settings)

    def test_redirect_handler_refuses_redirect(self):
        self.assertIsNone(RejectRedirect().redirect_request(None, None, 302, "", None, "https://example.test"))

    def test_transient_retry_and_retry_after_floor(self):
        opened = Mock()
        opened.open.side_effect = [IncompleteRead(b"partial"), http_error(429, "7"), response(b"[1]")]
        sleeps = []
        result = fetch(request_url(2021, 2025), self.settings, opener=opened, sleep=sleeps.append)
        self.assertEqual(result, b"[1]")
        self.assertEqual(sleeps, [1.0, 7])
        self.assertEqual(opened.open.call_count, 3)

    def test_non_retryable_or_long_window_stops(self):
        for code, after in [(403, None), (302, None), (429, "120")]:
            opened = Mock()
            opened.open.side_effect = http_error(code, after)
            with self.subTest(code=code), self.assertRaises(RetrievalError):
                fetch(request_url(2021, 2025), self.settings, opener=opened, sleep=lambda _: self.fail())
            self.assertEqual(opened.open.call_count, 1)

    def test_rejects_invalid_media_and_oversize(self):
        for body in [response(b"{}", "text/html"), response(b"123")]:
            opened = Mock()
            opened.open.return_value = body
            with self.assertRaises(RetrievalError):
                fetch(request_url(2021, 2025), replace(self.settings, max_bytes=2), opener=opened)

    def test_retrieval_exhaustion(self):
        opened = Mock()
        opened.open.side_effect = URLError("offline sample")
        with self.assertRaisesRegex(RetrievalError, "attempts exhausted"):
            fetch(request_url(2021, 2025), self.settings, opener=opened, sleep=lambda _: None)
        self.assertEqual(opened.open.call_count, self.settings.attempts)

    def test_normalize_rejects_bad_source_duplicate_and_missing(self):
        cases = [b"html", b"[]", fixture([row(2024, None)]),
                 fixture([row(2024, 1), row(2024, 2)]), fixture([row(2026, 1)]),
                 fixture([row(2024, True)]), fixture([row(2024, float("nan"))]),
                 fixture([row(2024, 1) | {"countryiso3code": "IRQ"}])]
        for content in cases:
            with self.subTest(content=content), self.assertRaises(DataError):
                self.run_fixture(content)
        self.assertFalse(self.db.exists())

    def test_snapshot_dedup_change_and_provenance(self):
        raw = fixture([row(2025, 4.25), row(2024, 3), row(2022, None)])
        first = self.run_fixture(raw)
        second = self.run_fixture(raw)
        self.assertEqual(first["missing_years"], [2021, 2022, 2023])
        self.assertEqual(first["change_from_previous_year_pp"], "1.25")
        self.assertEqual(first["availability_status"], "latest_only")
        self.assertEqual(first["freshness"]["state"], "fresh")
        self.assertNotEqual(first["run_id"], second["run_id"])
        with closing(sqlite3.connect(self.db)) as c:
            self.assertEqual(c.execute("SELECT sha256, raw FROM snapshot").fetchall(),
                             [(hashlib.sha256(raw).hexdigest(), raw)])
            self.assertEqual(c.execute("SELECT COUNT(*) FROM collection_run").fetchone()[0], 2)
            js = json.loads(c.execute("SELECT canonical_json FROM canonical_record WHERE record_id LIKE '%:2022'").fetchone()[0])
            self.assertIsNone(js["payload"]["available_at"])
            self.assertEqual(js["payload"]["missing_reason"], "publisher_null")

    def test_rollback_keeps_prior_snapshot(self):
        self.run_fixture(fixture([row(2025, 1)]))
        with closing(sqlite3.connect(self.db)) as c, c:
            c.execute("""CREATE TRIGGER reject_records BEFORE INSERT ON canonical_record
                BEGIN SELECT RAISE(ABORT,'intentional test failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.run_fixture(fixture([row(2025, 2)]))
        with closing(sqlite3.connect(self.db)) as c:
            for table in ("snapshot", "collection_run"):
                self.assertEqual(c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 1)

    def test_missing_predecessor_yields_no_change(self):
        value = self.run_fixture(fixture([row(2025, 42), row(2023, 11)]))
        self.assertIsNone(value["change_from_previous_year_pp"])

    def test_bad_config_and_cli_failure_are_explicit(self):
        cfg = self.db.with_suffix(".toml")
        cfg.write_text("[pipeline]\nattempts = 99\n", encoding="utf-8")
        with patch("sys.stdout", new_callable=io.StringIO) as out, self.assertLogs(level="ERROR"):
            status = main(["collect", "--db", str(self.db), "--start-year", "2021",
                           "--end-year", "2025", "--config", str(cfg)])
        self.assertEqual(status, 2)
        self.assertEqual(json.loads(out.getvalue())["category"], "configuration_error")

    def test_normalizer_marks_publisher_time_unknown(self):
        _, _, _, records = normalize(fixture([row(2025, 3)]), start_year=2025, end_year=2025,
                                     retrieved_at=AS_OF, url=request_url(2025, 2025))
        self.assertIsNone(records[1]["payload"]["available_at"])
        self.assertEqual(records[1]["payload"]["citations"], [records[0]["id"]])
