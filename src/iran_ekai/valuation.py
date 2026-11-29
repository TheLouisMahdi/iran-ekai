"""Cross-market USDT proxies using verified, time-aligned quote bands."""

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

from .economics import Number, denomination, positive
from .timebase import freshness, iso, utc


@dataclass(frozen=True)
class Quote:
    base: str
    quote: str
    bid: Number
    ask: Number
    observed_at: datetime | str
    available_at: datetime | str
    market: str
    source_id: str
    citation_id: str
    regime: str
    status: str
    price_type: str
    verification: str


@dataclass(frozen=True)
class Valuation:
    route: str
    bid_proxy: Decimal
    ask_proxy: Decimal
    denomination: str
    as_of: str
    inputs: tuple[Quote, ...]
    price_type: str = "indicative"

    @property
    def midpoint(self) -> Decimal:
        return (self.bid_proxy + self.ask_proxy) / 2


def usdt_proxy(usdt_usd: Quote, local_fx: Quote, *, as_of: datetime | str,
               max_age: timedelta, max_skew: timedelta,
               usd_aed: Quote | None = None, output_unit: str = "TOMAN") -> Valuation:
    """Use USD/local FX or USD/AED and AED/local FX. Bands are non-executable."""
    if max_skew < timedelta(0) or max_age < timedelta(0):
        raise ValueError("limits must be nonnegative")
    local_base = "AED" if usd_aed is not None else "USD"
    if (usdt_usd.base, usdt_usd.quote) != ("USDT", "USD"):
        raise ValueError("expected USD per USDT")
    if local_fx.base != local_base or local_fx.quote not in {"IRR", "TOMAN"}:
        raise ValueError("local FX leg must quote the expected pivot in IRR or TOMAN")
    if local_fx.regime != "open_market":
        raise ValueError("local FX leg must represent the open-market regime")
    if usd_aed is not None and (usd_aed.base, usd_aed.quote) != ("USD", "AED"):
        raise ValueError("expected AED per USD")
    inputs = (usdt_usd, local_fx) if usd_aed is None else (usdt_usd, usd_aed, local_fx)
    as_of = utc(as_of)
    instants = [utc(leg.observed_at) for leg in inputs]
    if max(instants) - min(instants) > max_skew:
        raise ValueError("quotes are too far apart")
    bid, ask = Decimal(1), Decimal(1)
    for leg, instant in zip(inputs, instants, strict=True):
        if not all((leg.market, leg.source_id, leg.citation_id, leg.regime)):
            raise ValueError("quote provenance is required")
        reference = leg is usd_aed and leg.price_type == "reference"
        if leg.verification != "verified" or (leg.status != "open" and not reference):
            raise ValueError("market quote must be verified and open")
        if leg.price_type not in {"observed_trade", "indicative", "executable"} and not reference:
            raise ValueError("unsupported quote class")
        if not instant <= utc(leg.available_at) <= as_of:
            raise ValueError("quote availability is outside the as-of window")
        if freshness(instant, as_of, max_age) != "fresh":
            raise ValueError("all quote legs must be fresh")
        leg_bid, leg_ask = positive(leg.bid), positive(leg.ask)
        if leg_bid > leg_ask:
            raise ValueError("bid exceeds ask")
        bid, ask = bid * leg_bid, ask * leg_ask
    return Valuation(
        "USDT-USD-AED-LOCAL" if usd_aed else "USDT-USD-LOCAL",
        denomination(bid, local_fx.quote, output_unit),
        denomination(ask, local_fx.quote, output_unit),
        output_unit, iso(as_of), inputs,
    )


def route_divergence(direct: Valuation, regional: Valuation) -> Decimal:
    """Regional midpoint versus direct midpoint in percent; not a confidence interval."""
    if (direct.route, regional.route) != ("USDT-USD-LOCAL", "USDT-USD-AED-LOCAL"):
        raise ValueError("expected direct and regional routes")
    if direct.denomination != regional.denomination or direct.as_of != regional.as_of:
        raise ValueError("align output unit and as-of time before comparing")
    return (regional.midpoint / positive(direct.midpoint) - 1) * 100
