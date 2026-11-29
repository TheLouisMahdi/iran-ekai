from pathlib import Path
from unittest import TestCase

from jsonschema import ValidationError

from iran_ekai.contracts import validator

SCHEMA = Path(__file__).resolve().parents[1] / "schemas/consumer-price-v1.schema.json"
LISTING = dict(schema_version=1,id="sample",price_type="listing",price="130",
    denomination="TOMAN",quantity="1",quantity_unit="package",product_variant_id="sample-1",
    quality="standard",geography="IRN-THR",seller_stratum="store",availability="in_stock",
    discount="regular",observed_at="2026-11-29T09:20:00Z",retrieved_at="2026-11-29T09:22:00Z",
    source_id="sample-source",citation_id="sample-citation")


class ConsumerSchemaTests(TestCase):
    def test_transaction_requires_settlement_evidence(self):
        schema=validator(SCHEMA)
        schema.validate(LISTING)
        with self.assertRaises(ValidationError):
            schema.validate(LISTING | {"price_type":"completed_transaction"})
        schema.validate(LISTING | {"price_type":"completed_transaction","settlement_evidence_id":"evidence-1"})

    def test_aggregate_requires_method_id_and_positive_price(self):
        schema=validator(SCHEMA)
        with self.assertRaises(ValidationError):
            schema.validate(LISTING | {"price_type":"official_aggregate"})
        with self.assertRaises(ValidationError):
            schema.validate(LISTING | {"price":"-200"})
        schema.validate(LISTING | {"price_type":"official_aggregate","aggregation_method_id":"method-1"})
