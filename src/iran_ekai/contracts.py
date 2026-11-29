"""Reference validation for structurally and semantically versioned records."""

import json
from datetime import date
from pathlib import Path

from .economics import decimal
from .timebase import utc


def validator(schema_path: Path):
    """Build the optional Draft 2020-12 validator, checking schema and formats."""
    from jsonschema import Draft202012Validator, FormatChecker

    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema, format_checker=FormatChecker(formats=("date", "date-time", "uri")))


def validate(record: dict, schema_validator) -> None:
    """Raise ValidationError or ValueError. Validate references in the storage layer."""
    schema_validator.validate(record)
    kind, fields = record["kind"], record["payload"]
    if kind in {"market_price", "exchange_rate"}:
        if fields["base_asset"] == fields["quote_currency"]:
            raise ValueError("base and quote must differ")
        bid, ask = fields["bid"], fields["ask"]
        if (bid is None) != (ask is None):
            raise ValueError("quoted bands must have both sides")
        if bid is not None and decimal(bid) > decimal(ask):
            raise ValueError("bid exceeds ask")
        available_at = fields["available_at"]
        if available_at is not None and utc(available_at) < utc(fields["timestamp"]):
            raise ValueError("quote availability precedes observation")
    elif kind == "forecast":
        start, end = utc(fields["horizon_start"]), utc(fields["horizon_end"])
        cutoff, created = utc(fields["cutoff_at"]), utc(fields["created_at"])
        if not utc(fields["last_input_available_at"]) <= cutoff <= created < start <= end:
            raise ValueError("forecast as-of or horizon ordering is invalid")
        uncertainty = fields["uncertainty"]
        lo, hi = decimal(uncertainty["lower"]), decimal(uncertainty["upper"])
        if lo > hi or decimal(uncertainty["nominal_coverage"]) >= 1:
            raise ValueError("prediction interval or coverage is invalid")
    elif kind == "economic_observation":
        if date.fromisoformat(fields["period_start"]) > date.fromisoformat(fields["period_end"]):
            raise ValueError("observation period is reversed")
        available_at = fields["available_at"]
        if fields["availability_status"] == "contemporaneous" and available_at is None:
            raise ValueError("contemporaneous records require availability time")
        if available_at is not None and utc(available_at) > utc(fields["retrieved_at"]):
            raise ValueError("data was retrieved before availability")
    elif kind == "actual_outcome":
        if not utc(fields["period_start"]) <= utc(fields["period_end"]) <= utc(fields["available_at"]):
            raise ValueError("outcome period or availability is invalid")
    elif kind == "forecast_evaluation":
        if utc(fields["evaluated_at"]) < utc(fields["cutoff_at"]):
            raise ValueError("evaluation precedes its cutoff")
        if fields["disposition"] == "scored" and not any(x is not None for x in fields["metrics"].values()):
            raise ValueError("scored evaluation needs a defined metric")
