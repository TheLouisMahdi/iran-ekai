"""Forecast ledger, availability and fixed-cohort tests."""

import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from iran_ekai import forecast, memory
from iran_ekai.history import daily
from iran_ekai.timebase import utc


class ForecastTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.db = Path(temporary.name) / "forecast.sqlite"
        self.series = memory.Series("fixture.daily", "fixture", "TEST", "USD/barrel", "daily",
                                    "test", "synthetic", "synthetic test data", "test", "test")

    def ingest(self, values, seen):
        memory.ingest(self.db, self.series, [daily(period, value) for period, value in values.items()],
                      source_url="https://example.invalid/public-observations", received_at=seen,
                      raw=memory.packed(values).encode())

    def test_issue_precedes_target_and_reuses_explicit_cutoff(self):
        cutoff = "2026-01-09T12:00:00Z"
        self.ingest({"2026-01-03": "7", "2026-01-08": "10"}, cutoff)
        with patch.object(forecast, "_now", return_value=utc("2026-01-09T14:00:00Z")):
            issued = forecast.issue(self.db, self.series.id, "2026-01-10", cutoff=cutoff)
            self.assertEqual(issued, forecast.issue(self.db, self.series.id, "2026-01-10", cutoff=cutoff))
            seasonal = forecast.issue(self.db, self.series.id, "2026-01-10", model="weekly-naive-v1")
            self.assertEqual(seasonal["point"], "7")
            for when in ("2026-01-09", "2026-01-17"):
                with self.assertRaises(ValueError):
                    forecast.issue(self.db, self.series.id, when)
            with self.assertRaisesRegex(ValueError, "cutoff"):
                forecast.issue(self.db, self.series.id, "2026-01-10", cutoff="2026-01-09T16:00:00Z")
        self.assertEqual(issued["point"], "10")
        self.assertEqual(issued["target_start"], "2026-01-10T00:00:00.000000Z")
        self.assertIsNone(issued["prediction_interval"])
        self.assertLessEqual(issued["input"]["known_at"], issued["cutoff"])
        self.assertLess(issued["created_at"], issued["target_start"])
        self.assertEqual(len(forecast.recent(self.db)["records"]), 2)

    def test_training_uses_latest_eligible_and_respects_withdrawal(self):
        self.ingest({"2026-01-07": "8", "2026-01-08": "10"}, "2026-01-09T10:00:00Z")
        self.ingest({"2026-01-08": None}, "2026-01-09T11:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-09T12:00:00Z")):
            before = forecast.issue(self.db, self.series.id, "2026-01-10", cutoff="2026-01-09T10:30:00Z")
            after = forecast.issue(self.db, self.series.id, "2026-01-10")
            no_seasonal = forecast.issue(self.db, self.series.id, "2026-01-10", model="weekly-naive-v1")
        self.assertEqual(before["point"], "10")
        self.assertEqual(after["point"], "8")
        self.assertEqual(no_seasonal["status"], "insufficient_vintage_inputs")

    def test_outcome_states_first_numeric_vintage_and_append_only(self):
        self.ingest({"2026-01-08": "10"}, "2026-01-09T10:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-09T12:00:00Z")):
            issued = forecast.issue(self.db, self.series.id, "2026-01-10")
            self.assertEqual(forecast.score(self.db, issued["id"])["status"], "target_in_progress")
        self.ingest({"2026-01-10": None}, "2026-01-11T12:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-11T13:00:00Z")):
            self.assertEqual(forecast.score(self.db, issued["id"])["status"], "awaiting_numeric_outcome")
        self.ingest({"2026-01-10": "11"}, "2026-01-12T12:00:00Z")
        self.ingest({"2026-01-10": "13"}, "2026-01-13T12:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-14T12:00:00Z")):
            score = forecast.score(self.db, issued["id"])
            self.assertEqual(score["outcome"]["value"], "11")
            self.assertEqual(score["signed_error"], "-1")
            self.assertEqual(score["absolute_error"], "1")
            self.assertEqual(score, forecast.score(self.db, issued["id"]))
        self.assertEqual(forecast.recent(self.db)["records"][0]["evaluation"], score)
        with memory.database(self.db, write=True) as connection:
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("DELETE FROM forecast_issue")
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("UPDATE forecast_evaluation SET record='{}'")

    def test_score_ready_skips_gaps_and_uses_first_complete_outcome(self):
        self.ingest({"2026-01-08": "10"}, "2026-01-09T10:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-09T12:00:00Z")):
            missing, first, second, future, misaligned = [
                forecast.issue(self.db, self.series.id, f"2026-01-{target}")["id"]
                for target in (10, 11, 12, 16, 13)
            ]
            self.assertEqual(forecast.score_ready(self.db)["scored"], 0)
        self.ingest({"2026-01-11": None, "2026-01-12": "21"}, "2026-01-13T12:00:00Z")
        self.ingest({"2026-01-11": "11"}, "2026-01-14T12:00:00Z")
        self.ingest({"2026-01-11": "15", "2026-01-12": "22"}, "2026-01-15T12:00:00Z")
        memory.ingest(self.db, self.series, [memory.Point("2026-01-13", "2026-01-13T01:00:00Z",
                      "2026-01-14T01:00:00Z", "25")], source_url="https://example.invalid/partial",
                      received_at="2026-01-15T13:00:00Z", raw=b"misaligned fixture")
        with patch.object(forecast, "_now", return_value=utc("2026-01-15T14:00:00Z")):
            one = forecast.score_ready(self.db, limit=1)
            self.assertEqual(one["scored"], 1)
            self.assertEqual(one["records"][0]["forecast_id"], first)
            self.assertEqual(one["records"][0]["outcome"]["value"], "11")
            self.assertEqual(one["records"][0], forecast.score(self.db, first))
            two = forecast.score_ready(self.db, limit=1)
            self.assertEqual(two["scored"], 1)
            self.assertEqual(two["records"][0]["forecast_id"], second)
            self.assertEqual(two["records"][0]["outcome"]["value"], "21")
            self.assertEqual(forecast.score_ready(self.db)["records"], [])
            records = forecast.recent(self.db)["records"]
            self.assertEqual({r["forecast"]["id"] for r in records if r["evaluation"] is None},
                             {missing, future, misaligned})

    def test_score_ready_rolls_back_on_write_failure(self):
        self.ingest({"2026-01-08": "10"}, "2026-01-09T10:00:00Z")
        with patch.object(forecast, "_now", return_value=utc("2026-01-09T12:00:00Z")):
            forecast.issue(self.db, self.series.id, "2026-01-10")
            forecast.issue(self.db, self.series.id, "2026-01-11")
        self.ingest({"2026-01-10": "11", "2026-01-11": "12"}, "2026-01-12T12:00:00Z")
        with memory.database(self.db, write=True) as connection:
            connection.execute("""CREATE TRIGGER fail_second_score BEFORE INSERT ON forecast_evaluation
                WHEN EXISTS (SELECT 1 FROM forecast_evaluation)
                BEGIN SELECT RAISE(ABORT, 'test write failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            forecast.score_ready(self.db)
        self.assertTrue(all(row["evaluation"] is None for row in forecast.recent(self.db)["records"]))

    def test_strict_and_descriptive_evaluation_are_distinct(self):
        self.ingest({"2026-01-03": "7", "2026-01-08": "10"}, "2026-01-09T12:00:00Z")
        self.ingest({"2026-01-08": "20", "2026-01-10": "11"}, "2026-01-11T10:00:00Z")
        self.ingest({"2026-01-10": "15"}, "2026-01-12T12:00:00Z")
        kwargs = {"as_of": "2026-01-13T12:00:00Z"}
        strict = forecast.backtest(self.db, self.series.id, "2026-01-10", "2026-01-11", **kwargs)
        self.assertEqual(strict["mode"], "captured_vintage_replay")
        self.assertEqual(strict["metrics"]["persistence-v1"]["mae"], "1")
        self.assertEqual(strict["metrics"]["weekly-naive-v1"]["rmse"], "4")
        self.assertEqual(strict["excluded"], {"outcome_unavailable": 1, "inputs_unavailable": 0})
        self.assertEqual(strict["targets"][0]["inputs"]["persistence-v1"]["value"], "10")
        self.assertEqual(strict["targets"][0]["actual"]["value"], "11")
        descriptive = forecast.backtest(self.db, self.series.id, "2026-01-10", "2026-01-11",
                                        retrospective=True, **kwargs)
        self.assertEqual(descriptive["mode"], "latest_snapshot_descriptive")
        self.assertEqual(descriptive["metrics"]["persistence-v1"]["mae"], "5")
        self.assertEqual(descriptive["targets"][0]["actual"]["value"], "15")

    def test_late_archive_cannot_prove_earlier_availability(self):
        self.ingest({"2026-01-03": "7", "2026-01-08": "10", "2026-01-10": "11"}, "2026-01-11T12:00:00Z")
        result = forecast.backtest(self.db, self.series.id, "2026-01-10", "2026-01-10")
        self.assertEqual(result["status"], "insufficient_sample")
        self.assertEqual(result["excluded"]["inputs_unavailable"], 1)
        self.assertIsNone(result["metrics"]["persistence-v1"]["mae"])

    def test_invalid_windows_fail_before_query(self):
        for first, last in (("2026-01-03", "2026-01-02"), ("2024-01-01", "2026-01-01"),
                            ("0001-01-01", "0001-01-01"), ("9999-12-31", "9999-12-31")):
            with self.assertRaises(ValueError):
                forecast.backtest(self.db, "absent", first, last)
        with self.assertRaises(ValueError):
            forecast.recent(self.db, limit=0)
        with self.assertRaises(ValueError):
            forecast.score_ready(self.db, limit=101)
