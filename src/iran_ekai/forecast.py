"""Point forecasts and rolling-origin verification over captured daily vintages."""

import hashlib
import json
from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal, localcontext

from .memory import database, day, instant, packed

MODELS = ("persistence-v1", "weekly-naive-v1")
MAX_LOOKBACK_DAYS = 14
MAX_BACKTEST_DAYS = 366


def _now():
    return datetime.now(UTC)


def _midnight(date):
    return datetime.combine(date, time.min, UTC)


def _definition(connection, series):
    row = connection.execute("SELECT definition FROM memory_series WHERE id=?", (series,)).fetchone()
    if row is None:
        raise ValueError("unknown forecast series")
    definition = json.loads(row["definition"])
    if definition["frequency"] != "daily":
        raise ValueError("forecast baselines require a daily series")
    return definition


def _tables(connection):
    connection.execute("""CREATE TABLE IF NOT EXISTS forecast_issue (
        id TEXT PRIMARY KEY, series TEXT NOT NULL REFERENCES memory_series(id),
        model TEXT NOT NULL, target TEXT NOT NULL, cutoff TEXT NOT NULL,
        created_at TEXT NOT NULL, record TEXT NOT NULL,
        UNIQUE(series, model, target, cutoff)
    )""")
    connection.execute("""CREATE TABLE IF NOT EXISTS forecast_evaluation (
        id TEXT PRIMARY KEY REFERENCES forecast_issue(id),
        scored_at TEXT NOT NULL, record TEXT NOT NULL
    )""")
    connection.execute("CREATE INDEX IF NOT EXISTS forecast_target ON forecast_issue(target, id)")
    for table in ("forecast_issue", "forecast_evaluation"):
        for operation in ("update", "delete"):
            connection.execute(f"""CREATE TRIGGER IF NOT EXISTS {table}_{operation}_denied
                BEFORE {operation.upper()} ON {table}
                BEGIN SELECT RAISE(ABORT, 'forecast ledger is append-only'); END""")


def _revisions(connection, series, first, last, known_by):
    groups = defaultdict(list)
    for row in connection.execute("""
        SELECT o.revision, o.period, o.period_start, o.period_end, o.known_at, o.value,
            b.url, b.digest FROM memory_observation AS o JOIN memory_batch AS b ON o.batch=b.id
        WHERE o.series=? AND o.period BETWEEN ? AND ? AND o.known_at<=?
        ORDER BY o.period, o.known_at, o.revision
    """, (series, first.isoformat(), last.isoformat(), known_by)):
        groups[row["period"]].append(dict(row))
    return groups


def _input(vintages, target, cutoff, model, *, retrospective=False):
    days = (7,) if model == "weekly-naive-v1" else range(1, MAX_LOOKBACK_DAYS + 1)
    for offset in days:
        period = target - timedelta(days=offset)
        start, end = _window(period)
        for record in reversed(vintages.get(period.isoformat(), ())):
            if (record["period_start"], record["period_end"]) != (start, end):
                continue
            if not retrospective and (record["period_end"] > cutoff or record["known_at"] > cutoff):
                continue
            if record["value"] is not None:
                return record
            break   # Respect an explicit missing or withdrawn latest vintage.
    return None


def _observation_reference(row):
    return {key: row[key] for key in ("revision", "period", "period_start", "period_end",
                                     "known_at", "value", "url", "digest")}


def issue(db, series, target, *, model=MODELS[0], cutoff=None):
    """Commit an immutable forecast using the runtime clock and captured inputs."""
    if model not in MODELS:
        raise ValueError("unsupported forecast model")
    target_date = day(target)
    starts = _midnight(target_date)
    ends = starts + timedelta(days=1)
    with database(db, write=True) as connection:
        definition = _definition(connection, series)
        _tables(connection)
        created = _now()
        known_by = instant(created if cutoff is None else cutoff)
        if not known_by <= instant(created) < instant(starts):
            raise ValueError("input cutoff must precede or equal issuance, before target starts")
        if not 1 <= (target_date - created.date()).days <= 7:
            raise ValueError("forecast target must be within the next seven UTC days")
        existing = connection.execute(
            "SELECT record FROM forecast_issue WHERE series=? AND model=? AND target=? AND cutoff=?",
            (series, model, target, known_by),
        ).fetchone()
        if existing:
            return json.loads(existing["record"])
        vintages = _revisions(connection, series, target_date - timedelta(days=MAX_LOOKBACK_DAYS),
                              target_date - timedelta(days=1), known_by)
        selected = _input(vintages, target_date, known_by, model)
        if selected is None:
            return {"status": "insufficient_vintage_inputs", "series": series, "model": model,
                    "target": target, "cutoff": known_by}
        if instant(_now()) >= instant(starts):
            raise ValueError("forecast issuance did not complete before target start")
        reference = _observation_reference(selected)
        record = {"status": "issued", "kind": "point_forecast", "series": series, "model": model,
                  "schema_version": 1, "target": target, "target_start": instant(starts),
                  "target_end": instant(ends), "unit": definition["unit"],
                  "point": reference["value"], "prediction_interval": None,
                  "cutoff": known_by, "created_at": instant(created), "input": reference}
        record["id"] = hashlib.sha256(packed(record).encode()).hexdigest()
        connection.execute("INSERT INTO forecast_issue VALUES(?, ?, ?, ?, ?, ?, ?)",
                           (record["id"], series, model, target, known_by, record["created_at"], packed(record)))
        return record


def _window(target):
    return instant(_midnight(target)), instant(_midnight(target + timedelta(days=1)))


def _outcome(vintages, target, *, retrospective=False):
    start, end = _window(day(target))
    rows = vintages.get(target, ())
    if retrospective:
        rows = rows[-1:]
    return next((row for row in rows if row["value"] is not None
                 and row["period_start"] == start and row["period_end"] == end), None)


def _error(point, outcome):
    with localcontext() as context:
        context.prec = 66   # Memory amounts allow up to 25 integer and 40 fractional places.
        return Decimal(point) - Decimal(outcome)


def _write_score(connection, record, observed, now):
    error = _error(record["point"], observed["value"])
    result = {"status": "scored", "schema_version": 1, "forecast_id": record["id"],
              "outcome_policy": "first_captured_numeric_revision", "scored_at": now,
              "outcome": _observation_reference(observed), "unit": record["unit"],
              "signed_error": str(error), "absolute_error": str(error.copy_abs())}
    connection.execute("INSERT INTO forecast_evaluation VALUES(?, ?, ?)",
                       (record["id"], now, packed(result)))
    return result


def score(db, forecast_id):
    """Score once against the first captured numeric observation of the exact target."""
    with database(db, write=True) as connection:
        _tables(connection)
        issued = connection.execute("SELECT record FROM forecast_issue WHERE id=?", (forecast_id,)).fetchone()
        if issued is None:
            raise ValueError("unknown issued forecast")
        previous = connection.execute("SELECT record FROM forecast_evaluation WHERE id=?", (forecast_id,)).fetchone()
        if previous:
            return json.loads(previous["record"])
        record = json.loads(issued["record"])
        now = instant(_now())
        if now < record["target_end"]:
            return {"status": "target_in_progress", "forecast_id": forecast_id}
        target = day(record["target"])
        vintages = _revisions(connection, record["series"], target, target, now)
        observed = _outcome(vintages, record["target"])
        if observed is None:
            return {"status": "awaiting_numeric_outcome", "forecast_id": forecast_id}
        return _write_score(connection, record, observed, now)


def score_ready(db, *, limit=30):
    """Score a bounded batch of newly resolvable forecasts in one transaction."""
    if type(limit) is not int or not 1 <= limit <= 100:
        raise ValueError("forecast score limit must be between 1 and 100")
    with database(db, write=True) as connection:
        _tables(connection)
        now = instant(_now())
        # Skip missing outcomes before applying the limit so older gaps cannot block progress.
        rows = connection.execute("""
            SELECT f.record AS forecast, o.revision, o.period, o.period_start, o.period_end,
                o.known_at, o.value, b.url, b.digest
            FROM forecast_issue AS f
            LEFT JOIN forecast_evaluation AS e ON e.id = f.id
            JOIN memory_observation AS o ON o.revision = (
                SELECT revision FROM memory_observation
                WHERE series = f.series AND period = f.target AND known_at <= :now
                    AND value IS NOT NULL AND period_start = f.target || 'T00:00:00.000000Z'
                    AND period_end = date(f.target, '+1 day') || 'T00:00:00.000000Z'
                ORDER BY known_at, revision LIMIT 1
            )
            JOIN memory_batch AS b ON b.id = o.batch
            WHERE f.target < :today AND e.id IS NULL
            ORDER BY f.target, f.id LIMIT :limit
        """, {"now": now, "today": now[:10], "limit": limit}).fetchall()
        records = [_write_score(connection, json.loads(row["forecast"]), row, now) for row in rows]
    return {"status": "checked", "as_of": now, "limit": limit, "scored": len(records), "records": records}


def recent(db, *, limit=30):
    """Return issued forecasts with attached evaluations, newest first."""
    if type(limit) is not int or not 1 <= limit <= 100:
        raise ValueError("forecast list limit must be between 1 and 100")
    with database(db, write=True) as connection:
        _tables(connection)
        rows = connection.execute("""
            SELECT forecast_issue.record AS issue, forecast_evaluation.record AS evaluation
            FROM forecast_issue LEFT JOIN forecast_evaluation USING (id)
            ORDER BY forecast_issue.created_at DESC, id LIMIT ?
        """, (limit,)).fetchall()
    return {"records": [{"forecast": json.loads(row["issue"]),
                         "evaluation": json.loads(row["evaluation"]) if row["evaluation"] else None} for row in rows]}


def _metrics(errors):
    with localcontext() as context:
        context.prec = 28
        if not errors:
            return {"n": 0, "mae": None, "rmse": None}
        mae = sum(map(abs, errors)) / len(errors)
        rmse = (sum(value * value for value in errors) / len(errors)).sqrt()
    return {"n": len(errors), "mae": str(mae), "rmse": str(rmse)}


def backtest(db, series, first, last, *, as_of=None, retrospective=False):
    """Evaluate both preregistered baselines on the same completed daily outcomes."""
    start, end = day(first), day(last)
    length = (end - start).days + 1
    if (not 1 <= length <= MAX_BACKTEST_DAYS
            or start < date.min + timedelta(days=MAX_LOOKBACK_DAYS) or end == date.max):
        raise ValueError("backtest must contain 1 to 366 UTC days")
    now = _now()
    latest = instant(now if as_of is None else as_of)
    if latest > instant(now) or instant(_midnight(end + timedelta(days=1))) > latest:
        raise ValueError("backtest cutoff must be current or historical and targets must be complete")
    with database(db) as connection:
        definition = _definition(connection, series)
        groups = _revisions(connection, series, start - timedelta(days=MAX_LOOKBACK_DAYS), end, latest)
    pairs = []
    errors = {name: [] for name in MODELS}
    exclusions = {"outcome_unavailable": 0, "inputs_unavailable": 0}
    for offset in range(length):
        target = start + timedelta(days=offset)
        key = target.isoformat()
        cutoff = instant(_midnight(target) - timedelta(microseconds=1))
        actual = _outcome(groups, key, retrospective=retrospective)
        inputs = {model: _input(groups, target, cutoff, model, retrospective=retrospective) for model in MODELS}
        if actual is None:
            status = "outcome_unavailable"
        elif any(row is None for row in inputs.values()):
            status = "inputs_unavailable"
        else:
            status = "scored"
            for model, record in inputs.items():
                errors[model].append(_error(record["value"], actual["value"]))
        if status != "scored":
            exclusions[status] += 1
        pairs.append({"target": key, "origin_cutoff": cutoff, "status": status,
                      "actual": _observation_reference(actual) if actual is not None else None,
                      "inputs": {model: _observation_reference(row) if row is not None else None
                                 for model, row in inputs.items()}})
    return {"status": "evaluated" if errors[MODELS[0]] else "insufficient_sample", "series": series,
            "unit": definition["unit"], "as_of": latest, "first": first, "last": last,
            "mode": "latest_snapshot_descriptive" if retrospective else "captured_vintage_replay",
            "target_count": length, "excluded": exclusions,
            "metrics": {model: _metrics(values) for model, values in errors.items()}, "targets": pairs}
