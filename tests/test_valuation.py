"""All inputs are synthetic research fixtures."""

from dataclasses import replace
from datetime import timedelta
from decimal import Decimal
from unittest import TestCase

from iran_ekai.valuation import Quote, route_divergence, usdt_proxy

T = "2026-11-29T09:00:00Z"
SETTINGS = dict(as_of=T, max_age=timedelta(minutes=10), max_skew=timedelta(minutes=2))
USDT = Quote("USDT", "USD", "0.99", "1.01", T, T, "example-global", "s-usdt",
             "c-usdt", "regulated_spot", "open", "indicative", "verified")
USD = Quote("USD", "IRR", 3000000, 3020000, T, T, "example-domestic",
            "s-usd", "c-usd", "open_market", "open", "indicative", "verified")
AED = replace(USD, base="AED", quote="TOMAN", bid=81000, ask=82000)
REFERENCE = replace(USDT, base="USD", quote="AED", bid="3.6725", ask="3.6725",
                    status="closed", price_type="reference", source_id="s-aed")


class ValuationTests(TestCase):
    def test_direct_route_in_correct_denomination(self):
        value = usdt_proxy(USDT, USD, **SETTINGS)
        self.assertEqual(value.route, "USDT-USD-LOCAL")
        self.assertEqual(value.bid_proxy, Decimal("297000"))
        self.assertEqual(value.ask_proxy, Decimal("305020"))
        self.assertEqual(value.denomination, "TOMAN")
        self.assertEqual(value.price_type, "indicative")
        self.assertEqual(value.inputs, (USDT, USD))

    def test_aed_route_preserves_provenance(self):
        value = usdt_proxy(USDT, AED, usd_aed=REFERENCE, **SETTINGS)
        self.assertEqual(value.bid_proxy, Decimal("294497.775"))
        self.assertEqual(value.ask_proxy, Decimal("304156.450"))
        self.assertEqual(value.inputs[1].source_id, "s-aed")
        self.assertLess(route_divergence(usdt_proxy(USDT, USD, **SETTINGS), value), 0)

    def test_wrong_market_or_currency_legs_rejected(self):
        for quote in [AED, replace(USD, regime="official"), replace(USD, quote="USD")]:
            with self.subTest(quote=quote), self.assertRaises(ValueError):
                usdt_proxy(USDT, quote, **SETTINGS)

    def test_crossed_stale_future_skewed_and_unpublished_rejected(self):
        examples = [
            (replace(USD, bid=3100000), SETTINGS),
            (replace(USD, observed_at="2026-11-29T08:40:00Z"),
             SETTINGS | {"max_skew": timedelta(minutes=40)}),
            (replace(USD, observed_at="2026-11-29T09:01:00Z",
                     available_at="2026-11-29T09:01:00Z"), SETTINGS),
            (replace(USD, observed_at="2026-11-29T08:57:00Z"), SETTINGS),
            (replace(USD, available_at="2026-11-29T09:01:00Z"), SETTINGS),
        ]
        for quote, settings in examples:
            with self.subTest(quote=quote), self.assertRaises(ValueError):
                usdt_proxy(USDT, quote, **settings)

    def test_eligibility_and_provenance(self):
        for quote in [replace(USD, status="halted"), replace(USD, verification="unverified"),
                      replace(USD, citation_id=""), replace(USD, price_type="reference")]:
            with self.subTest(quote=quote), self.assertRaises(ValueError):
                usdt_proxy(USDT, quote, **SETTINGS)

    def test_divergence_requires_matched_clock_and_denomination(self):
        a = usdt_proxy(USDT, USD, **SETTINGS)
        b = usdt_proxy(USDT, AED, usd_aed=REFERENCE, output_unit="IRR", **SETTINGS)
        with self.assertRaises(ValueError):
            route_divergence(a, b)
