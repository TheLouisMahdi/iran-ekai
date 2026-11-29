"""Synthetic records cover each v1 payload. The live sample is tested separately."""

from copy import deepcopy
from pathlib import Path
from unittest import TestCase

from jsonschema import ValidationError

from iran_ekai.contracts import validate, validator

T0 = "2026-11-29T08:00:00Z"
T1 = "2026-11-29T09:00:00Z"
T2 = "2026-11-30T09:00:00Z"
T3 = "2026-12-01T09:00:00Z"
URL = "https://example.test/reference"
LINKS = ["reference-1"]
QUOTE = dict(base_asset="USD", quote_currency="IRR", iranian_denomination="TOMAN",
             market="example-market", regime="open_market", timestamp=T0, available_at=T1,
             source_id="source", trading_status="open", price_type="executable", bid="100",
             ask="102", value=None, freshness="fresh", verification="verified", citations=LINKS)
EVENT = dict(occurred_at=T0, first_reported_at=T1, jurisdiction="IRN",
             actors=["example"], summary="Synthetic fixture", citations=LINKS)
EXAMPLES = {
    "economic_observation": dict(metric_id="metric", geography="IRN", period_start="2025-01-01",
        period_end="2025-12-31", unit="percent", value="5.2", missing_reason=None,
        availability_status="latest_only", available_at=None, revision="2026-11-11",
        source_id="source", retrieved_at=T0, citations=LINKS),
    "market_price": QUOTE,
    "exchange_rate": QUOTE,
    "news_article": dict(title="Example", language="fa", url=URL, source_id="source",
        published_at=T0, retrieved_at=T1, citations=LINKS),
    "economic_event": EVENT | {"event_type": "economic"},
    "political_event": EVENT | {"event_type": "political"},
    "information_source": dict(name="Example", publisher="Sample", url=URL, access_method="Public",
        license="example", verification="example", verified_at=T1),
    "economic_hypothesis": dict(statement="Example", mechanism="Example", falsification_rule="Example",
        alternatives=["alt"], status="proposed", created_at=T1, citations=LINKS),
    "research_finding": dict(hypothesis_id=None, method="Example", result="Example", limitations=["Example"],
        created_at=T1, citations=LINKS, classification="unverified_claim"),
    "forecast": dict(created_at=T1, cutoff_at=T0, last_input_available_at=T0, vintage_ids=["version"],
        model_id="sample", model_version="0.1", target_id="sample-series", unit="percent",
        horizon_start=T2, horizon_end=T3, point="12.1", assumptions=["Synthetic assumption"],
        uncertainty=dict(method="simulated", lower="2", upper="22", nominal_coverage="0.9",
                         calibration_id="example-calibration"),
        invalidation_conditions=["Target missing"], citations=LINKS),
    "actual_outcome": dict(target_id="sample-series", period_start=T2, period_end=T2, available_at=T3,
        revision="sample-release", unit="percent", value="15.2", citations=LINKS),
    "forecast_evaluation": dict(forecast_id="a", outcome_id="b", cutoff_at=T0, evaluated_at=T3,
        policy_id="p", disposition="scored", metrics={"mae": "3.1", "mape_pct": None}),
    "source_citation": dict(source_id="source", publisher="Publisher", url=URL, locator="Section A",
        retrieved_at=T1, content_sha256=None, license="example"),
    "data_quality_assessment": dict(record_id="a", method="review", flags=["stale"],
        disposition="quarantine", evaluated_at=T1),
}


def envelope(kind, **changes):
    return {"schema_version": 1, "id": "example-record", "kind": kind,
            "payload": deepcopy(EXAMPLES[kind]) | changes}


class ContractTests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.schema = validator(Path(__file__).resolve().parents[1] / "schemas/record-v1.schema.json")

    def test_every_kind_has_a_valid_example(self):
        self.assertEqual(set(EXAMPLES), set(self.schema.schema["$defs"]))
        for kind in EXAMPLES:
            with self.subTest(kind=kind):
                validate(envelope(kind), self.schema)

    def test_market_requires_denomination_and_executable_eligibility(self):
        for changes in [dict(iranian_denomination=None), dict(trading_status="halted"),
                        dict(freshness="stale"), dict(verification="unverified"),
                        dict(bid=None, value="100"), dict(bid="1e5")]:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                validate(envelope("market_price", **changes), self.schema)

    def test_market_semantics(self):
        for changes in [dict(bid="110"), dict(base_asset="IRR"), dict(available_at="2026-11-29T07:00:00Z")]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate(envelope("exchange_rate", **changes), self.schema)

    def test_look_ahead_and_horizon_ordering(self):
        for changes in [dict(last_input_available_at=T1), dict(cutoff_at=T2),
                        dict(horizon_start=T1), dict(horizon_end=T1)]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate(envelope("forecast", **changes), self.schema)

    def test_invalid_interval_values(self):
        for changes in [dict(lower="30"), dict(nominal_coverage="1.1")]:
            record = envelope("forecast")
            record["payload"]["uncertainty"].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate(record, self.schema)

    def test_observation_explicit_missing_and_vintage(self):
        with self.assertRaises(ValidationError):
            validate(envelope("economic_observation", value=None), self.schema)
        validate(envelope("economic_observation", value=None, missing_reason="publisher_null"), self.schema)
        with self.assertRaises(ValueError):
            validate(envelope("economic_observation", availability_status="contemporaneous"), self.schema)

    def test_scoring_needs_outcome_and_defined_metric(self):
        with self.assertRaises(ValidationError):
            validate(envelope("forecast_evaluation", outcome_id=None), self.schema)
        with self.assertRaises(ValueError):
            validate(envelope("forecast_evaluation", metrics={"mape_pct": None}), self.schema)

    def test_format_checks_reject_ambiguous_calendar_and_instant(self):
        with self.assertRaises(ValidationError):
            validate(envelope("economic_observation", period_start="2025-01-32"), self.schema)
        for moment in ("2026-11-29T08:00:00-00:00", "2026-11-29T25:00:00Z"):
            with self.subTest(moment=moment), self.assertRaises(ValidationError):
                validate(envelope("exchange_rate", timestamp=moment), self.schema)
        with self.assertRaises(ValidationError):
            validate(envelope("source_citation", url="https://example.test/weird path"), self.schema)
