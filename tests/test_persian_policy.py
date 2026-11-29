from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from iran_ekai.persian import (
    TERMS, ascii_digits, gregorian, iran_year_period, month_period, number,
    solar_hijri, tehran_day, tehran_timestamp, text,
)
from iran_ekai.source_policy import Policy, select


class PersianTests(TestCase):
    def test_mixed_digits_and_letters(self):
        self.assertEqual(ascii_digits("۱۴٠۵-۰٨-06"), "1405-08-06")
        self.assertEqual(text("  شاخص  قيمت مصرف‌کننده "), "شاخص قیمت مصرف کننده")
        self.assertEqual(TERMS[text("تورم نقطه‌به‌نقطه")], "cpi_yoy")

    def test_localized_numbers(self):
        self.assertEqual(number("−۱۲٬۳۴۵٫۶۷٪", percent=True), Decimal("-12345.67"))
        self.assertEqual(number("۳/۴", slash_decimal=True), Decimal("3.4"))
        for value in ("۳/۴", "۱٬۲۳", "۲.٫۳", "۰۰/۱/۲", "١٢٣ ريال", "NaN"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                number(value)

    def test_nowruz_and_leap_boundary(self):
        self.assertEqual(gregorian("۱۴۰۳/۱۲/۳۰"), date(2025, 3, 20))
        self.assertEqual(gregorian("۱۴۰۴-۰۱-۰۱"), date(2025, 3, 21))
        self.assertEqual(solar_hijri(date(2026, 3, 21)), "1405-01-01")
        with self.assertRaises(ValueError):
            gregorian("۱۴۰۴-۱۲-۳۰")

    def test_month_and_fiscal_year(self):
        self.assertEqual(month_period(1405, 7), (date(2026, 9, 23), date(2026, 10, 22)))
        self.assertEqual(iran_year_period(1404), (date(2025, 3, 21), date(2026, 3, 20)))
        self.assertEqual(month_period(1403, 12)[1], date(2025, 3, 20))

    def test_tehran_time_and_dst(self):
        self.assertEqual(tehran_timestamp("۱۴۰۵/۰۸/۰۶", "۱۵:۴۸:۰۲"),
                         datetime(2026, 10, 28, 12, 18, 2, tzinfo=UTC))
        self.assertEqual(tehran_day(datetime(2026, 10, 27, 22, tzinfo=UTC)), date(2026, 10, 28))
        with self.assertRaises(ValueError):
            tehran_timestamp("1400-01-02", "00:30")


def candidate(source, **options):
    return {"source_id": source, "series_key": "national:cpi:mom:1405-07",
            "authorized": True, "verified": True, "freshness": "fresh", "value": "4.4"} | options


class PolicyTests(TestCase):
    def setUp(self):
        self.policy = Policy.read()
        self.target = "national:cpi:mom:1405-07"

    def select(self, items, **opts):
        return select(self.policy, "domestic_statistics", items, series_key=self.target, **opts)

    def test_no_international_fallback(self):
        out = self.select([candidate("worldbank-wdi"), candidate("imf-weo")])
        self.assertEqual(out["status"], "unavailable")
        self.assertIsNone(out["selected"])
        self.assertTrue(self.policy.eligible("comparative_statistics", "worldbank-wdi"))

    def test_republication_is_explicit_and_same_upstream(self):
        republished = candidate("mehr-sci-cpi")
        official = candidate("statistical-center-iran")
        self.assertEqual(self.select([republished])["status"], "unavailable")
        self.assertEqual(self.select([republished], allow_republication=True)["selected"], republished)
        combined = self.select([republished, official], allow_republication=True)
        self.assertEqual(combined["selected"], official)
        self.assertEqual(combined["independent_upstreams"], ["statistical-center-iran"])

    def test_stale_unlicensed_incompatible_excluded(self):
        for options in ({"freshness":"stale"}, {"authorized":False},
                        {"verified":False}, {"series_key":"different_base"}):
            with self.subTest(options=options):
                self.assertEqual(self.select([candidate("statistical-center-iran", **options)])["status"],
                                 "unavailable")

    def test_differences_only_for_independent_same_series(self):
        out = select(self.policy, "domestic_market",
                     [candidate("wallex",value="3010"), candidate("nobitex",value="3000")],
                     series_key=self.target)
        self.assertEqual(out["independent_upstreams"], ["nobitex","wallex"])
        self.assertEqual(out["comparisons"][0]["difference"], "10")

    def test_config_cannot_promote_international_source_to_domestic(self):
        with TemporaryDirectory() as folder:
            cfg = Path(folder) / "policy.toml"
            cfg.write_text('[priorities]\ndomestic_statistics=["worldbank-wdi"]\n[freshness]\n')
            with self.assertRaisesRegex(ValueError, "disallowed"):
                Policy.read(cfg)

    def test_aggregate_cannot_corroborate_its_own_publishers(self):
        policy=Policy.read()
        expanded=Policy(policy.priorities | {"domestic_market":("nerkhara","tgju","bonbast")},
                        policy.cpi_period_max_days,policy.trade_max_seconds,policy.book_max_seconds,
                        policy.indicative_max_seconds)
        out=select(expanded,"domestic_market",[candidate("nerkhara"),candidate("tgju"),candidate("bonbast")],
                   series_key=self.target)
        self.assertEqual(out["independent_upstreams"],["nerkhara"])
        self.assertEqual(out["comparisons"],[])
