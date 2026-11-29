import json
import sqlite3
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from iran_ekai import events, research_index
from iran_ekai.pipeline import RetrievalError


START = datetime(2026, 11, 29, 9, tzinfo=UTC)
SEED = Path(__file__).resolve().parents[1] / "data" / "phase02" / "iran-events.json"


def report(title, doi="10.1234/test.1"):
    return {"DOI": doi, "title": [title], "published": {"date-parts": [[1999, 5]]}}


def response(*items):
    return json.dumps({"status": "ok", "message-type": "work-list",
                       "message": {"items": items}}).encode()


class ResearchIndexTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "research.sqlite"

    def poll(self, raw, at=START, topic="inflation-en"):
        return research_index.watch(self.db, topic, fetch=lambda *_: raw, clock=lambda: at)

    def test_public_url_and_metadata_only_projection(self):
        url = urlsplit(research_index.request_url("inflation-fa"))
        params = parse_qs(url.query)
        self.assertEqual((url.scheme, url.netloc, url.path), ("https", "api.crossref.org", "/v1/works"))
        self.assertEqual(params["query.bibliographic"], ["ایران تورم"])
        self.assertEqual(set(params["select"][0].split(",")), {"DOI", "title", "published"})
        with self.assertRaisesRegex(ValueError, "unknown"):
            research_index.watch(self.db, "https://example.org")
        self.assertFalse(self.db.exists())

    def test_parser_preserves_plain_title_excludes_unrelated_and_deduplicates_doi(self):
        raw = response(report("تورم در ايران"), report("Iran correction", "10.1234/TEST.1"),
                       report("Unrelated case", "10.1234/test.2"),
                       report("Iran\n<script>\u202ewarn()</script>", "10.1234/test.3"),
                       report("Iran invalid DOI", "https://bad.example"))
        selected, dropped = research_index.parse_metadata(raw)
        self.assertEqual(dropped, 3)
        self.assertEqual(selected, [("10.1234/test.1", "تورم در ايران", None, 1999),
                                    ("10.1234/test.3", "Iran <script>warn()</script>", None, 1999)])
        with self.assertRaisesRegex(ValueError, "no usable"):
            research_index.parse_metadata(response({}))

    def test_visibility_begins_at_receipt_and_revisions_are_reconstructible(self):
        clocks = iter([START, START + timedelta(seconds=7)])
        first = research_index.watch(
            self.db, "inflation-en", fetch=lambda *_: response(report("Inflation in Iran")),
            clock=lambda: next(clocks),
        )
        second = self.poll(response(report("Inflation and policy in Iran")), at=START + timedelta(hours=7))
        third = self.poll(response(report("Inflation and policy in Iran")), at=START + timedelta(hours=14))
        self.assertEqual((first["inserted"], second["inserted"], third["inserted"]), (1, 1, 0))
        self.assertEqual(research_index.search(self.db, "تورم", as_of=START)["results"], [])
        early = research_index.search(self.db, "تورم", as_of=START + timedelta(hours=1))["results"]
        later = research_index.search(self.db, "تورم", as_of=START + timedelta(hours=10))["results"]
        self.assertEqual(early[0]["title"], "Inflation in Iran")
        self.assertEqual(later[0]["title"], "Inflation and policy in Iran")
        self.assertEqual(early[0]["publication_year"], 1999)
        self.assertEqual(early[0]["verification"], "discovery_candidate")
        self.assertEqual(early[0]["capture_sha256"], first["sha256"])

    def test_failed_polls_are_audited_and_still_consume_local_budget(self):
        def fail(*_):
            raise RetrievalError("HTTP 429")

        outcome = research_index.watch(self.db, "inflation-en", fetch=fail, clock=lambda: START)
        self.assertEqual((outcome["status"], outcome["detail"]), ("failed", "HTTP 429"))
        same_topic = self.poll(response(), START + timedelta(hours=2))
        other_topic = self.poll(response(), START + timedelta(seconds=30), "inflation-fa")
        self.assertEqual((same_topic["status"], other_topic["status"]), ("deferred", "deferred"))
        with sqlite3.connect(self.db) as connection:
            self.assertEqual(connection.execute("SELECT status, detail FROM research_poll").fetchone(),
                             ("failed", "HTTP 429"))
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM research_work").fetchone()[0], 0)
        connection.close()

    def test_returns_attributed_events_without_writing_during_search(self):
        seed = json.loads(SEED.read_text(encoding="utf-8"))
        end = START + timedelta(days=1)
        events.import_events(self.db, seed, end)
        before = self.db.read_bytes()
        found = research_index.search(self.db, "تتر", as_of=end)
        curated = [item for item in found["results"] if item["kind"] == "curated_event"]
        self.assertTrue(curated)
        self.assertTrue(any(item["citations"] for item in curated))
        self.assertTrue(all("limitations" in item for item in curated))
        self.assertEqual(before, self.db.read_bytes())

    def test_persian_normalization_and_missing_database(self):
        self.assertEqual(research_index.search(self.db, "ریال")["status"], "insufficient_evidence")
        self.assertFalse(self.db.exists())
        self.poll(response(report("قیمت ريال در ايران")))
        self.assertEqual(research_index.search(self.db, "ریال", as_of=START)["status"], "matched")
        with self.assertRaisesRegex(ValueError, "characters"):
            research_index.search(self.db, "ریال", limit=100)
