"""NerkhAra published market estimates. Retains publisher time and computation method."""

import json
import re
from datetime import timedelta
from decimal import Decimal

from .domestic_records import canonical, citation, digest, record_id
from .economics import positive
from .pipeline import DataError
from .timebase import freshness, iso, utc

SOURCE = "nerkhara"
API = "https://nerkhara.com/api/v1/latest/"
ATTRIBUTION = "NerkhAra (https://nerkhara.com)"
TERMS = "https://nerkhara.com/en/api/"
METHOD = "https://nerkhara.com/en/methodology/"
RIGHTS = "NerkhAra API terms permit use with attribution, link and publisher time. Underlying feed rights not established."

# asset identifier, publisher family, quote per physical unit, stated purity
INSTRUMENTS = {
    "usd": ("USD", "currency", "USD", None),
    "aed": ("AED", "currency", "AED", None),
    "eur": ("EUR", "currency", "EUR", None),
    "gold-18k": ("XAU18G", "gold", "gram", 18),
    "gold-24k": ("XAU24G", "gold", "gram", 24),
    "gold-mesghal": ("XAUMESGHAL", "gold", "mesghal", None),
    "coin-emami": ("EMAMICOIN", "coin", "coin", None),
    "coin-bahar-azadi": ("BAHARCOIN", "coin", "coin", None),
    "coin-half": ("HALFCOIN", "coin", "coin", None),
    "coin-quarter": ("QUARTERCOIN", "coin", "coin", None),
    "coin-gram": ("GRAMCOIN", "coin", "coin", None),
}


def url_for(instrument):
    if instrument not in INSTRUMENTS:
        raise ValueError("select an allowlisted Iranian market instrument")
    return f"{API}{instrument}.json"


def _utc_field(value):
    if not isinstance(value, str):
        raise DataError("missing publisher UTC timestamp")
    if re.fullmatch(r"[0-9-]{10}T[0-9:]{8}(?:\.[0-9]{1,6})?", value):
        value += "Z"  # vendor fields are explicitly named *_utc
    return utc(value)


def parse_estimate(raw, instrument, received, max_seconds):
    url = url_for(instrument)
    asset, family, per_unit, purity = INSTRUMENTS[instrument]
    try:
        data = json.loads(raw, parse_float=Decimal)
        item = data["item"]
        if (data["api"] != "nerkhara/v1" or data["documentation"] != TERMS
                or (item["id"], item["family"], item["unit"]) != (instrument, family, "IRT")):
            raise DataError("unexpected NerkhAra instrument, authority or denomination")
        method = item["method"]
        if method not in {"average", "derived"} or type(item["stale"]) is not bool:
            raise DataError("unknown price method or freshness state")
        generated, updated = _utc_field(data["generated_utc"]), _utc_field(item["updated_utc"])
        if not updated <= generated <= utc(received):
            raise DataError("publisher timestamps are in the future or out of order")
        amount = positive(item["price"])
        if amount > 10**18 or amount.as_tuple().exponent < -20:
            raise DataError("invalid estimated price precision")
        upstream_count = item.get("sources")
        if upstream_count is not None and (type(upstream_count) is not int or upstream_count < 1):
            raise DataError("invalid count of publisher inputs")
    except (ValueError, KeyError, TypeError, ArithmeticError, RecursionError) as exc:
        if isinstance(exc, DataError):
            raise
        raise DataError("malformed NerkhAra estimate") from exc

    state = "stale" if item["stale"] else freshness(updated, received, timedelta(seconds=max_seconds))
    market_regime = ("derived_fx_reference" if method == "derived" and family == "currency"
                     else "open_market_estimate")
    cit = citation(SOURCE, "NerkhAra", url, digest(raw), received,
                   f"latest estimate for {instrument}", RIGHTS)
    kind = "exchange_rate" if family == "currency" else "market_price"
    record = canonical(kind, record_id(cit["id"], instrument, state),
        base_asset=asset, quote_currency="IRR", iranian_denomination="TOMAN",
        market="NerkhAra Tehran reference", regime=market_regime, timestamp=iso(updated),
        available_at=iso(received), source_id=SOURCE, trading_status="unknown",
        price_type="indicative", bid=None, ask=None, value=format(amount, "f"),
        freshness=state, verification="provider_reported", citations=[cit["id"]])
    context = {
        "source_id": SOURCE, "classification": "independent_market_estimate",
        "instrument_id": instrument, "method": method, "attribution": ATTRIBUTION,
        "publication_link": "https://nerkhara.com", "terms_link": TERMS,
        "methodology_link": METHOD, "data_rights": RIGHTS, "source_count_reported": upstream_count,
        "upstream_publishers_possible": ["TGJU", "Bonbast"],
        "original_unit": "IRT", "quote_per": per_unit, "purity_karat": purity,
        "generated_at": iso(generated), "publisher_updated_at": iso(updated),
        "freshness": state, "max_age_seconds": max_seconds,
    }
    return [cit, record], context
