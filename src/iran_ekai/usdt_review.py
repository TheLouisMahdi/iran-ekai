"""Point-in-time evidence checklist for a domestic USDT restriction."""

from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from .events import timeline
from .memory import definitions, instant, observations
from .timebase import utc

SERIES = {
    "wallex.usdt.ohlcv.utc-daily": "venue_candle",
    "nerkhara.usd.utc-daily": "indicative_usd",
    "nerkhara.aed.utc-daily": "indicative_aed",
    "nerkhara.gold-18k.utc-daily": "indicative_gold",
    "nerkhara.usdt.utc-daily": "indicative_usdt",
}


def review(db, event_id, cutoff):
    if not db.is_file():
        raise ValueError("import an attributed economic memory database first")
    now = utc(cutoff)
    available = timeline(db, now, variable="USDT_IR")
    event = next((item for item in available if item["id"] == event_id and item["category"] in
                  {"usdt_suspension", "exchange_restriction"}), None)
    if event is None:
        return {"status": "event_unavailable_at_cutoff", "event_id": event_id, "as_of": instant(now)}
    present = {entry["id"]: entry for entry in definitions(db)}
    window_end = min(now.date(), date.fromisoformat(event["timeline_date"]))
    window_start = window_end - timedelta(days=14)
    context = []
    for identifier, role in SERIES.items():
        if identifier not in present:
            context.append({"series": identifier, "role": role, "state": "missing_series"})
            continue
        points = observations(db, identifier, now, first=window_start.isoformat(), last=window_end.isoformat())
        point = next((row for row in reversed(points) if row["value"] is not None), None)
        context.append({"series": identifier, "role": role, "state": "context_only" if point else "no_valued_rows",
                        "unit": present[identifier]["unit"], "record": point})
    return {
        "status": "insufficient_executable_evidence",
        "as_of": instant(now),
        "event": event,
        "context": context,
        "last_verified_tradable": None,
        "indicative_band": None,
        "forecast_id": None,
        "first_reopening_fill": None,
        "missing_evidence": [
            "Verified, synchronized international USDT/USD and comparable domestic bid/ask quotes",
            "Publisher-confirmed matching status and an independently captured first eligible reopening trade",
            "Timestamped depth, spread, and settlement evidence for the predeclared size",
        ],
        "conditional_scenarios": [
            {"id": "restriction_persists", "condition": "No matching resumption is verified",
             "invalidation": "Venue publishes effective open status and an eligible trade is captured"},
            {"id": "banded_reopening", "condition": "Venue resumes matching within a price band",
             "invalidation": "Venue publishes unrestricted matching and independent fills corroborate"},
            {"id": "market_reopening", "condition": "Venue resumes unrestricted matching with eligible depth",
             "invalidation": "Verified band, halt, insufficient depth or inaccessible settlement"},
        ],
    }


def add_command(commands):
    command = commands.add_parser("usdt-review", help="Audit USDT event evidence at an explicit cutoff")
    command.add_argument("--db", required=True, type=Path)
    command.add_argument("--event-id", required=True)
    command.add_argument("--as-of")
    command.set_defaults(usdt_review=True)


def run(args):
    return review(args.db, args.event_id, args.as_of or datetime.now(UTC))
