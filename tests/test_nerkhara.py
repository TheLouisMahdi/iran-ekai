"""Synthetic market estimate fixtures."""

import json
from datetime import UTC, datetime
from unittest import TestCase

from iran_ekai.nerkhara import TERMS, parse_estimate, url_for
from iran_ekai.pipeline import DataError

NOW = datetime(2026, 11, 29, 9, 30, tzinfo=UTC)


def rate(instrument="usd", family="currency", **options):
    return json.dumps({"api":"nerkhara/v1","documentation":TERMS,
        "generated_utc":"2026-11-29T09:28:00",
        "item":{"id":instrument,"family":family,"unit":"IRT","price":"12345.50",
                "updated_utc":"2026-11-29T09:27:00","stale":False,
                "sources":2,"method":"average"}|options}).encode()


class EstimateTests(TestCase):
    def test_usd_estimate_toman_and_attributed(self):
        records, ctx=parse_estimate(rate(), "usd", NOW, 1200)
        self.assertEqual(records[-1]["kind"],"exchange_rate")
        fields=records[-1]["payload"]
        self.assertEqual((fields["iranian_denomination"],fields["value"]),("TOMAN","12345.50"))
        self.assertEqual(fields["trading_status"],"unknown")
        self.assertEqual(fields["price_type"],"indicative")
        self.assertIsNone(fields["bid"])
        self.assertEqual(ctx["freshness"],"fresh")
        self.assertIn("https://nerkhara.com",ctx["attribution"])

    def test_cross_derived_rates_use_distinct_regime(self):
        records,ctx=parse_estimate(rate("aed",method="derived",sources=None),"aed",NOW,1200)
        self.assertEqual(records[-1]["payload"]["regime"],"derived_fx_reference")
        self.assertIsNone(ctx["source_count_reported"])

    def test_gold_purity_and_units(self):
        for instrument, purity, unit in (("gold-18k",18,"gram"),("gold-24k",24,"gram"),("gold-mesghal",None,"mesghal")):
            with self.subTest(instrument=instrument):
                records,ctx=parse_estimate(rate(instrument,"gold"),instrument,NOW,1200)
                self.assertEqual((ctx["purity_karat"],ctx["quote_per"]),(purity,unit))
                self.assertEqual(records[-1]["kind"],"market_price")

    def test_publisher_stale_or_age_is_not_freshened(self):
        self.assertEqual(parse_estimate(rate(stale=True),"usd",NOW,1200)[1]["freshness"],"stale")
        self.assertEqual(parse_estimate(rate(),"usd",NOW,60)[1]["freshness"],"stale")

    def test_invalid_route_and_units_are_rejected(self):
        with self.assertRaises(ValueError):
            url_for("../private")
        for raw in (rate("eur"),rate(unit="USD"),rate(updated_utc="2026-11-29T09:29:00"),rate(price="NaN")):
            with self.subTest(raw=raw), self.assertRaises(DataError):
                parse_estimate(raw,"usd",NOW,1200)
