import json
import tempfile
import unittest
from pathlib import Path

from iran_ekai.events import import_events
from iran_ekai.usdt_review import review

ROOT = Path(__file__).resolve().parents[1]
EVENT = "wallex-usdt-halt-notice-2026-11-28"


class USDTReviewTests(unittest.TestCase):
    def test_receipt_cutoff_and_abstention(self):
        with tempfile.TemporaryDirectory() as directory:
            db = Path(directory) / "history.sqlite"
            events = json.loads((ROOT / "data/phase02/iran-events.json").read_text(encoding="utf-8"))
            now = "2026-11-29T12:00:00Z"
            import_events(db, events, now)
            historical = review(db, EVENT, "2026-11-28T23:59:00Z")
            self.assertEqual(historical["status"], "event_unavailable_at_cutoff")
            available = review(db, EVENT, now)
            self.assertEqual(available["status"], "insufficient_executable_evidence")
            self.assertIsNone(available["indicative_band"])
            self.assertIsNone(available["first_reopening_fill"])
            self.assertEqual(len(available["conditional_scenarios"]), 3)
