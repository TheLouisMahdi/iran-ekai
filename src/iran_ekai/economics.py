"""Deterministic Decimal arithmetic. Returns are fractions unless named percent."""

from decimal import Decimal
from statistics import stdev
from typing import TypeAlias

Number: TypeAlias = Decimal | int | str


def decimal(value: Number) -> Decimal:
    """Require exact inputs. Parse upstream JSON floats with parse_float=Decimal."""
    if isinstance(value, bool) or not isinstance(value, (Decimal, int, str)):
        raise TypeError("use Decimal, int or a decimal string")
    result = Decimal(value)
    if not result.is_finite():
        raise ValueError("number must be finite")
    return result


def positive(value: Number) -> Decimal:
    result = decimal(value)
    if result <= 0:
        raise ValueError("number must be positive")
    return result


def denomination(amount: Number, source: str, target: str) -> Decimal:
    """Convert IRR and TOMAN. A toman represents ten rials in this contract."""
    scales = {"IRR": Decimal("1"), "TOMAN": Decimal("10")}
    if source not in scales or target not in scales:
        raise ValueError("expected denomination IRR or TOMAN")
    return decimal(amount) * scales[source] / scales[target]


def cross_rate(first: Number, second: Number, *, base: str, pivot: str,
               quote: str, second_base: str) -> Decimal:
    """Compose pivot/base times quote/pivot. Currency codes are case-sensitive."""
    if not all((base, pivot, quote)) or second_base != pivot or len({base, pivot, quote}) != 3:
        raise ValueError("cross-rate legs must share the intermediate currency")
    return positive(first) * positive(second)


def simple_return(current: Number, previous: Number) -> Decimal:
    now = decimal(current)
    if now < 0:
        raise ValueError("current level cannot be negative")
    return now / positive(previous) - 1


def percent_change(current: Number, previous: Number) -> Decimal:
    """Signed delta relative to a nonzero base magnitude, in percent."""
    before = decimal(previous)
    if before == 0:
        raise ValueError("baseline cannot be zero")
    return (decimal(current) - before) / abs(before) * 100


def purchasing_power(nominal: Number, cpi_now: Number, cpi_base: Number) -> Decimal:
    """Deflate a nominal value to the base period using comparable CPI levels."""
    return decimal(nominal) * positive(cpi_base) / positive(cpi_now)


def inflation_adjust(base_amount: Number, cpi_base: Number, cpi_target: Number) -> Decimal:
    """Express a base-period amount in target-period purchasing-power equivalents."""
    return purchasing_power(base_amount, cpi_base, cpi_target)


def sample_volatility(returns) -> Decimal:
    """Sample standard deviation of returns, measured per input time period."""
    values = [decimal(x) for x in returns]
    if len(values) < 2:
        raise ValueError("sample volatility requires two returns")
    return stdev(values)


def max_drawdown(levels) -> Decimal:
    """Maximum peak-to-trough fractional loss in strictly positive levels."""
    values = [positive(x) for x in levels]
    if not values:
        raise ValueError("drawdown requires at least one level")
    peak = values[0]
    worst = Decimal(0)
    for value in values:
        peak = max(peak, value)
        worst = max(worst, 1 - value / peak)
    return worst


def missing_periods(expected, values) -> list:
    """Preserve expected order, treating absent keys and null values as missing."""
    return [period for period in expected if values.get(period) is None]


def forecast_errors(actual, predicted) -> dict[str, Decimal | None]:
    """MAE, RMSE, actual sign bias (prediction minus actual), and MAPE in percent.

    MAPE is undefined if any actual is zero. MAE and RMSE still use all pairs.
    """
    pairs = [(decimal(a), decimal(p)) for a, p in zip(actual, predicted, strict=True)]
    if not pairs:
        raise ValueError("at least one paired observation is required")
    errors = [p - a for a, p in pairs]
    count = len(pairs)
    return {
        "mae": sum(map(abs, errors)) / count,
        "rmse": (sum(e * e for e in errors) / count).sqrt(),
        "bias": sum(errors) / count,
        "mape_pct": sum(abs((p - a) / a) for a, p in pairs) * 100 / count
        if all(a != 0 for a, _ in pairs) else None,
    }
