import json
import sqlite3
from datetime import UTC,datetime,timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from iran_ekai import events, memory
from iran_ekai.history import daily

URL="https://data.example.test/source"
SERIES=memory.Series("demo","sample","USD_IR","TOMAN/USD","daily","estimate",
                     "indicative","Method","Sample publisher","Test only")
AT=datetime(2026,1,5,12,tzinfo=UTC)


def event():
    return {
        "id":"sample-event","category":"usdt_suspension","title":"Test notice","language":"fa",
        "time_zone":"Asia/Tehran","announced_at":"2026-01-04T20:45:00Z",
        "announced_date":"2026-01-05","effective_at":None,"effective_date":None,
        "scheduled_effective_at":"2026-01-06T21:00:00+03:30","scheduled_end_at":None,
        "variables":["USDT_IR"],"verification":"primary_announcement_verified",
        "supporting":[{"url":URL,"publisher":"Synthetic publisher","language":"fa","authority":"iranian_primary",
                       "observed_at":AT.isoformat(),"locator":"Example","statement":"Scheduled"}],
        "contradictory":[],"limitations":"Test data. Actual occurrence unknown.",
    }


class TemporalMemoryTests(TestCase):
    def setUp(self):
        td=TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.db=Path(td.name)/"test.sqlite"
        self.next=AT+timedelta(days=1)

    def store(self, rows, when=AT, raw=b"one", definition=SERIES):
        return memory.ingest(self.db,definition,rows,source_url=URL,received_at=when,raw=raw)

    def test_observation_is_hidden_until_receipt_and_revision_is_frozen(self):
        self.store([daily("2026-01-02","15")])
        self.assertEqual(memory.observations(self.db,"demo",AT-timedelta(microseconds=1)),[])
        self.store([daily("2026-01-02","17")],self.next,b"two")
        self.assertEqual(memory.observations(self.db,"demo",AT)[0]["value"],"15")
        self.assertEqual(memory.observations(self.db,"demo",self.next)[0]["value"],"17")
        self.assertEqual(self.store([daily("2026-01-02","15")])["unchanged"],1)

    def test_dedup_decimal_shape_and_reversion(self):
        self.store([daily("2026-01-02","15")])
        self.assertEqual(self.store([daily("2026-01-02","15.00")],self.next,b"metadata")["unchanged"],1)
        self.store([daily("2026-01-02","17")],self.next,b"new")
        third=self.next+timedelta(days=1)
        self.assertEqual(self.store([daily("2026-01-02","15")],third)["revisions"],1)
        self.assertEqual(memory.observations(self.db,"demo",third)[0]["value"],"15")

    def test_duplicate_or_partial_input_and_provenance_mismatch_fail_atomically(self):
        p=daily("2026-01-02",20)
        for bad in [[p,p],[daily("2026-01-05",20)]]:
            with self.assertRaises(ValueError):
                self.store(bad)
        with self.assertRaisesRegex(ValueError,"digest"):
            memory.ingest(self.db,SERIES,[p],source_url=URL,received_at=AT,raw=b"one",source_digest="a"*64)
        self.assertEqual(memory.definitions(self.db),[])

    def test_period_boundary_and_denomination_changes_are_rejected(self):
        from dataclasses import replace
        p=daily("2026-01-02","16")
        self.store([p])
        with self.assertRaisesRegex(ValueError,"boundary"):
            self.store([replace(p,start="2026-01-02T01:00:00Z")],self.next,b"other")
        with self.assertRaisesRegex(ValueError,"definition"):
            self.store([p],self.next,b"other",replace(SERIES,unit="IRR/USD"))
        self.assertEqual(memory.observations(self.db,"demo",self.next)[0]["value"],"16")

    def test_unchanged_copy_does_not_reset_first_known_clock(self):
        self.store([daily("2026-01-02","10")])
        self.store([daily("2026-01-02","10")],self.next,b"new wrapping")
        row=memory.observations(self.db,"demo",self.next)[0]
        self.assertEqual(row["known_at"],memory.instant(AT))
        self.assertEqual(row["url"],URL)

    def test_future_events_and_naive_timestamps_rejected(self):
        e=event()
        with self.assertRaisesRegex(ValueError,"future"):
            events.import_events(self.db,[e],AT-timedelta(seconds=1))
        e["announced_at"]="2026-01-05T08:00:00"
        with self.assertRaises(ValueError):
            events.import_events(self.db,[e],AT)

    def test_scheduled_window_does_not_become_effective_and_queries_cut_off(self):
        e=event()
        self.assertEqual(events.import_events(self.db,[e],AT)["inserted"],1)
        self.assertEqual(events.import_events(self.db,[e],AT)["unchanged"],1)
        self.assertEqual(events.timeline(self.db,AT-timedelta(microseconds=1)),[])
        actual=events.timeline(self.db,AT,variable="USDT_IR")[0]
        self.assertEqual(actual["timeline_anchor"],"announcement")
        self.assertIsNone(actual["effective_at"])
        self.assertEqual(events.timeline(self.db,AT,variable="GOLD_IR"),[])

    def test_contradiction_is_versioned_and_preserves_earlier_event(self):
        e=event()
        events.import_events(self.db,[e],AT)
        later=e|{"verification":"disputed",
                 "contradictory":[e["supporting"][0]|{"observed_at":self.next.isoformat(),"statement":"Reported conflict"}]}
        events.import_events(self.db,[later],self.next)
        self.assertEqual(events.timeline(self.db,AT)[0]["verification"],"primary_announcement_verified")
        self.assertEqual(events.timeline(self.db,self.next)[0]["verification"],"disputed")
        with self.assertRaisesRegex(ValueError,"correction"):
            events.import_events(self.db,[e],self.next)
