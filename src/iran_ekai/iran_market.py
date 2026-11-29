"""Read-only public USDT market evidence with independent book and trade clocks."""

import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from .domestic_records import canonical, canonical_bytes, citation, digest, record_id
from .economics import positive
from .pipeline import DataError
from .timebase import freshness, iso, utc

VENUES = {
    "nobitex": (
        "Nobitex", "IRR", "USDTIRT",
        "https://apiv2.nobitex.ir/v3/orderbook/USDTIRT",
        "https://apiv2.nobitex.ir/v2/trades/USDTIRT",
    ),
    "tabdeal": (
        "Tabdeal", "TOMAN", "USDTIRT",
        "https://api1.tabdeal.org/r/api/v1/depth?symbol=USDTIRT",
        "https://api1.tabdeal.org/r/api/v1/trades?symbol=USDTIRT",
    ),
    "wallex": (
        "Wallex", "TOMAN", "USDTTMN",
        "https://api.wallex.ir/v1/depth?symbol=USDTTMN",
        "https://api.wallex.ir/v1/trades?symbol=USDTTMN",
    ),
}
RIGHTS = "Documented public read-only market endpoints. Redistribution license unconfirmed."


def _invalid_number(value):
    raise DataError(f"invalid JSON constant {value}")


def _load(raw):
    return json.loads(raw, parse_float=Decimal, parse_constant=_invalid_number)


def _epoch_ms(value):
    if type(value) is not int or not 1_000_000_000_000 <= value <= 9_999_999_999_999:
        raise DataError("expected millisecond market timestamp")
    return datetime(1970, 1, 1, tzinfo=UTC) + timedelta(milliseconds=value)


def _amount(value):
    val = positive(value)
    if val > 10**18 or val.as_tuple().exponent < -30:
        raise DataError("market numeric precision or size exceeds format")
    return val


def _levels(rows, *, is_wallex):
    if not isinstance(rows, list) or len(rows) > 2000:
        raise DataError("unsupported order book depth")
    values = []
    for row in rows:
        if is_wallex:
            p, q = row["price"], row["quantity"]
        else:
            p, q = row
        values.append((_amount(p), _amount(q)))
    return values


def _normalize(book, trades, source):
    if source == "nobitex":
        if book["status"] != "ok" or trades["status"] != "ok":
            raise DataError("Nobitex API reports failure")
        if not isinstance(trades["trades"], list) or len(trades["trades"]) > 1000:
            raise DataError("invalid public trade list")
        executed = [(_epoch_ms(row["time"]), _amount(row["price"]), _amount(row["volume"]))
                    for row in trades["trades"] if Decimal(row["volume"]) != 0]
        return (_epoch_ms(book["lastUpdate"]), _levels(book["bids"], is_wallex=False),
                _levels(book["asks"], is_wallex=False), executed)
    if source == "tabdeal":
        if not isinstance(trades, list) or len(trades) > 1000:
            raise DataError("invalid Tabdeal trade list")
        executed = [(_epoch_ms(row["time"]), _amount(row["price"]), _amount(row["qty"])) for row in trades]
        return None, _levels(book["bids"], is_wallex=False), _levels(book["asks"], is_wallex=False), executed
    if book["success"] is not True or trades["success"] is not True:
        raise DataError("Wallex API reports failure")
    trade_rows = trades["result"]["latestTrades"]
    if not isinstance(trade_rows, list) or len(trade_rows) > 1000:
        raise DataError("invalid public trade list")
    if any(row["symbol"] != VENUES[source][2] for row in trade_rows):
        raise DataError("unexpected Wallex trade symbol")
    executed = [(utc(row["timestamp"]), _amount(row["price"]), _amount(row["quantity"]))
                for row in trade_rows]
    values = book["result"]
    # Wallex public v1 depth does not publish a book timestamp.
    return None, _levels(values["bid"], is_wallex=True), _levels(values["ask"], is_wallex=True), executed


def _restriction(notice, source, now):
    if notice is None:
        return None
    from urllib.parse import urlsplit

    url = urlsplit(notice["url"])
    hosts = {"nobitex": {"nobitex.ir", "www.nobitex.ir", "t.me"},
             "wallex": {"wallex.ir", "www.wallex.ir", "t.me"},
             "tabdeal": {"tabdeal.org", "www.tabdeal.org", "t.me"}}
    if (notice["source_id"] != source or notice["symbol"] != VENUES[source][2]
            or notice["status"] not in {"halted", "restricted", "closed"}
            or url.scheme != "https" or url.netloc not in hosts[source]):
        raise DataError("invalid venue notice")
    if url.netloc == "t.me":
        channel = {"wallex":"wallexchange", "nobitex":"nobitexmarket", "tabdeal":"tabdealplatform"}[source]
        parts = url.path.lower().strip("/").split("/")
        if len(parts) != 2 or parts[0] != channel or not parts[1].isdigit():
            raise DataError("notice must cite the venue's individual post")
    start = utc(notice["effective_from"])
    end = utc(notice["effective_until"]) if notice.get("effective_until") else None
    if end is not None and end <= start:
        raise DataError("invalid venue notice window")
    return notice if start <= now and (end is None or now < end) else None


def parse_usdt(book_raw, trades_raw, source, *, book_received, trade_received, policy, notice=None):
    """Return both underlying citations, canonical records and structured source context."""
    venue, unit, symbol, book_url, trades_url = VENUES[source]
    end = utc(trade_received)
    book_received = utc(book_received)
    if book_received > end:
        raise DataError("invalid collection clock order")
    try:
        book_at, bids, asks, trades = _normalize(_load(book_raw), _load(trades_raw), source)
        restriction = _restriction(notice, source, end)
    except (ValueError, ArithmeticError, TypeError, KeyError, IndexError, RecursionError) as exc:
        if isinstance(exc, DataError):
            raise
        raise DataError(f"malformed {venue} data") from exc
    status = restriction["status"] if restriction else "unknown"
    book_state = freshness(book_at, book_received, timedelta(seconds=policy.book_max_seconds))
    state_age = timedelta(seconds=policy.trade_max_seconds)
    if any(t[0] > end for t in trades) or book_state == "future":
        raise DataError("exchange observation time is in the future")
    last = max(trades, key=lambda row: row[0]) if trades else None
    trade_state = freshness(last[0] if last else None, end, state_age)
    activity = "recent_execution_observed" if trade_state == "fresh" else "no_recent_execution_verified"
    if restriction:
        start = utc(restriction["effective_from"])
        activity = "published_restriction_conflicts_with_recent_execution" if any(row[0] >= start for row in trades) else "published_restriction"
        if trade_state == "fresh":
            trade_state = "stale"
        if book_state == "fresh":
            book_state = "stale"

    book_citation = citation(source, venue, book_url, digest(book_raw), book_received,
                             f"{symbol} public order book", RIGHTS)
    trade_citation = citation(source, venue, trades_url, digest(trades_raw), end,
                              f"{symbol} executed trades", RIGHTS)
    records = [book_citation, trade_citation]
    attributes = {
        "base_asset": "USDT", "quote_currency": "IRR", "iranian_denomination": unit,
        "market": venue, "regime": "domestic_crypto_venue",
        "source_id": source, "trading_status": status, "verification": "provider_reported",
    }
    if last:
        records.append(canonical(
            "market_price", record_id(trade_citation["id"], "last_trade", status, trade_state),
            **attributes, timestamp=iso(last[0]), available_at=iso(end), price_type="observed_trade",
            bid=None, ask=None, value=format(last[1], "f"), freshness=trade_state,
            citations=[trade_citation["id"]],
        ))
    best_bid = max((row[0] for row in bids), default=None)
    best_ask = min((row[0] for row in asks), default=None)
    book_valid = best_bid is not None and best_ask is not None and best_bid <= best_ask
    if book_at is not None and book_valid:
        records.append(canonical(
            "market_price", record_id(book_citation["id"], "best_levels", status, book_state),
            **attributes, timestamp=iso(book_at), available_at=iso(book_received), price_type="indicative",
            bid=format(best_bid, "f"), ask=format(best_ask, "f"), value=None, freshness=book_state,
            citations=[book_citation["id"]],
        ))
    active = [row for row in trades if freshness(row[0], end, state_age) == "fresh"]
    context = {
        "source_id": source, "upstream_id": source, "classification": "direct_market_feed",
        "symbol": symbol, "original_unit": unit, "normalized_quote_currency": "IRR",
        "trading_status": status, "status_evidence": restriction, "trade_activity": activity,
        "last_trade_timestamp": iso(last[0]) if last else None, "trade_freshness": trade_state,
        "trade_window_seconds": policy.trade_max_seconds, "sample_trade_count": len(active),
        "sample_trade_quantity_usdt": format(sum((row[2] for row in active), Decimal(0)), "f"),
        "book_timestamp": iso(book_at) if book_at else None, "book_freshness": book_state,
        "book_received_at": iso(book_received), "book_age_limit_seconds": policy.book_max_seconds,
        "bid_levels": len(bids), "ask_levels": len(asks),
        "best_bid_original": format(best_bid, "f") if best_bid is not None else None,
        "best_ask_original": format(best_ask, "f") if best_ask is not None else None,
        "spread_original": format(best_ask - best_bid, "f") if book_valid else None,
        "book_condition": "valid" if book_valid else "one_sided_or_crossed",
        "data_rights": RIGHTS,
    }
    # SQLite stores exact response bytes as hex with independent citation digests.
    raw = canonical_bytes({book_url: book_raw.hex(), trades_url: trades_raw.hex()})
    return raw, records, context
