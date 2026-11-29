"""Strict offset-aware instants and explicit freshness semantics."""

import re
from datetime import UTC, datetime, timedelta

_RFC3339 = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
    r"(?:\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})"
)


def utc(value: datetime | str) -> datetime:
    """Normalize a known-offset RFC 3339 timestamp or aware datetime."""
    if isinstance(value, str):
        if not _RFC3339.fullmatch(value) or value.endswith("-00:00"):
            raise ValueError("expected RFC 3339 with a known offset")
        if not value.endswith("Z") and (int(value[-5:-3]) > 23 or int(value[-2:]) > 59):
            raise ValueError("invalid timestamp offset")
        value = datetime.fromisoformat(value)
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("timestamp must be timezone-aware")
    return value.astimezone(UTC)


def iso(value: datetime | str) -> str:
    return utc(value).isoformat().replace("+00:00", "Z")


def freshness(observed_at: datetime | str | None, as_of: datetime | str,
              max_age: timedelta) -> str:
    """Return fresh, stale, future or unknown; threshold is inclusive."""
    if max_age < timedelta(0):
        raise ValueError("max_age must be nonnegative")
    as_of = utc(as_of)
    if observed_at is None:
        return "unknown"
    age = as_of - utc(observed_at)
    if age < timedelta(0):
        return "future"
    return "fresh" if age <= max_age else "stale"
