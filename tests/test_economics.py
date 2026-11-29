from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest import TestCase

from iran_ekai.economics import (
    cross_rate, decimal, denomination, forecast_errors, inflation_adjust, max_drawdown,
    missing_periods, percent_change, purchasing_power, sample_volatility, simple_return,
)
from iran_ekai.timebase import freshness, iso


class EconomicsTests(TestCase):
    def test_denominations_round_trip(self):
        self.assertEqual(denomination("123.45", "TOMAN", "IRR"), Decimal("1234.50"))
        self.assertEqual(denomination("123.45", "IRR", "TOMAN"), Decimal("12.345"))
        with self.assertRaises(ValueError):
            denomination(1, "USD", "TOMAN")

    def test_cross_rate_requires_shared_pivot(self):
        opts = dict(base="USDT", pivot="USD", quote="TOMAN")
        self.assertEqual(cross_rate("0.999", 100, second_base="USD", **opts), Decimal("99.9"))
        with self.assertRaises(ValueError):
            cross_rate(1, 100, second_base="AED", **opts)
        with self.assertRaises(ValueError):
            cross_rate(0, 100, second_base="USD", **opts)

    def test_percentage_and_simple_return_have_explicit_units(self):
        self.assertEqual(percent_change(120, 100), Decimal(20))
        self.assertEqual(percent_change(-5, -10), Decimal(50))
        self.assertEqual(simple_return(0, 20), Decimal(-1))
        with self.assertRaises(ValueError):
            percent_change(5, 0)

    def test_purchasing_power_and_inflation_adjustment(self):
        self.assertEqual(purchasing_power(150, 150, 100), Decimal(100))
        self.assertEqual(inflation_adjust(100, 100, 150), Decimal(150))
        with self.assertRaises(ValueError):
            purchasing_power(150, 0, 100)

    def test_risk(self):
        self.assertEqual(max_drawdown([100, 120, 90, 110]), Decimal("0.25"))
        self.assertEqual(sample_volatility([0, 3, 6]), Decimal(3))
        with self.assertRaises(ValueError):
            sample_volatility([1])
        with self.assertRaises(ValueError):
            max_drawdown([])

    def test_errors_keep_zero_actual_for_absolute_metrics(self):
        errors = forecast_errors([0, 100], [2, 98])
        self.assertEqual(errors, {"mae": Decimal(2), "rmse": Decimal(2),
                                  "bias": Decimal(0), "mape_pct": None})
        self.assertEqual(forecast_errors([100, -200], [90, -220])["mape_pct"], Decimal(10))
        with self.assertRaises(ValueError):
            forecast_errors([1], [])

    def test_types_and_missing(self):
        self.assertEqual(missing_periods([1, 2, 3], {1: 0, 3: None}), [2, 3])
        for value, exception in [(1.0, TypeError), (True, TypeError), ("NaN", ValueError)]:
            with self.subTest(value=value), self.assertRaises(exception):
                decimal(value)


class TimeTests(TestCase):
    def test_offset_to_utc(self):
        self.assertEqual(iso("2026-11-29T12:30:00+03:30"), "2026-11-29T09:00:00Z")
        self.assertEqual(iso(datetime(2026, 1, 1, tzinfo=timezone.utc)), "2026-01-01T00:00:00Z")

    def test_unknown_or_invalid_offsets(self):
        for x in ["2026-11-29T12:30:00-00:00", "2026-11-29", "2026-11-29T12:30:00+00:99"]:
            with self.subTest(x=x), self.assertRaises(ValueError):
                iso(x)

    def test_freshness_distinguishes_future_unknown_stale(self):
        now = "2026-11-29T09:00:00Z"
        for timestamp, status in [(None, "unknown"), ("2026-11-29T09:01:00Z", "future"),
                                  ("2026-11-29T08:49:59Z", "stale"),
                                  ("2026-11-29T08:50:00Z", "fresh")]:
            with self.subTest(status=status):
                self.assertEqual(freshness(timestamp, now, timedelta(minutes=10)), status)
