"""D-019 source roles and explicit selection of independent evidence."""

from dataclasses import dataclass
from importlib.resources import files
import tomllib

from .economics import decimal

ROLES = {
    "statistical-center-iran": ("domestic_statistics", "primary", "statistical-center-iran"),
    "mehr-sci-cpi": ("domestic_statistics", "republication", "statistical-center-iran"),
    "central-bank-iran": ("domestic_statistics", "distinct_series", "central-bank-iran"),
    "nerkhara": ("domestic_market", "indicative_publisher", "nerkhara"),
    "nobitex": ("domestic_market", "primary", "nobitex"),
    "wallex": ("domestic_market", "primary", "wallex"),
    "bitpin": ("domestic_market", "primary", "bitpin"),
    "tabdeal": ("domestic_market", "primary", "tabdeal"),
    "tgju": ("domestic_market", "indicative_publisher", "tgju"),
    "bonbast": ("domestic_market", "indicative_publisher", "bonbast"),
    "iran-mercantile-exchange": ("domestic_market", "primary", "iran-mercantile-exchange"),
    "worldbank-wdi": ("comparative_statistics", "secondary_comparison", "worldbank-wdi"),
    "imf-weo": ("comparative_statistics", "secondary_comparison", "imf-weo"),
    "us-ofac": ("global_factors", "primary", "us-ofac"),
    "us-eia": ("global_factors", "primary", "us-eia"),
    "opec-asb": ("global_factors", "primary", "opec-asb"),
}


@dataclass(frozen=True)
class Policy:
    priorities: dict[str, tuple[str, ...]]
    cpi_period_max_days: int
    trade_max_seconds: int
    book_max_seconds: int
    indicative_max_seconds: int

    @classmethod
    def read(cls, path=None):
        path = path or files("iran_ekai").joinpath("source_policy.toml")
        document = tomllib.loads(path.read_text(encoding="utf-8"))
        if set(document) != {"priorities", "freshness"}:
            raise ValueError("source policy requires priorities and freshness")
        priorities = {}
        for scope, values in document["priorities"].items():
            if scope not in {entry[0] for entry in ROLES.values()} or not isinstance(values, list):
                raise ValueError(f"invalid source scope {scope}")
            if len(set(values)) != len(values) or any(ROLES.get(s, (None,))[0] != scope for s in values):
                raise ValueError(f"duplicate or disallowed source in {scope}")
            if scope == "domestic_statistics" and "mehr-sci-cpi" in values:
                if "statistical-center-iran" not in values[:values.index("mehr-sci-cpi")]:
                    raise ValueError("SCI originals must precede SCI republications")
            priorities[scope] = tuple(values)
        limits = document["freshness"]
        if set(limits) != {"cpi_period_max_days", "trade_max_seconds", "book_max_seconds", "indicative_max_seconds"} or any(
            type(x) is not int or not 1 <= x <= 86400 for x in limits.values()
        ):
            raise ValueError("invalid freshness thresholds")
        return cls(priorities, **limits)

    def eligible(self, scope: str, source: str, *, allow_republication: bool = False) -> bool:
        return (source in self.priorities.get(scope, ())
                and (ROLES[source][1] != "republication" or allow_republication))


def select(policy: Policy, scope: str, candidates: list[dict], *, series_key: str,
           allow_republication: bool = False) -> dict:
    """Select only authorized, fresh evidence for the identical series and regime."""
    reasons, eligible = [], {}
    for item in candidates:
        source = item["source_id"]
        if not policy.eligible(scope, source, allow_republication=allow_republication):
            reason = "out_of_policy"
        elif item["series_key"] != series_key:
            reason = "incompatible_series"
        elif item.get("authorized") is not True or item.get("verified") is not True:
            reason = "missing_rights_or_verification"
        elif item.get("freshness") != "fresh":
            reason = "unavailable_or_stale"
        else:
            if source in eligible:
                raise ValueError("provide one current candidate per source and series")
            eligible[source] = item
            continue
        reasons.append({"source_id": source, "reason": reason})
    found = [eligible[source] for source in policy.priorities.get(scope, ()) if source in eligible]
    selected = found[0] if found else None
    representatives, counted = {}, set()
    for item in found:
        source = item["source_id"]
        upstream = ROLES[source][2]
        dependencies = {"tgju", "bonbast"} if source == "nerkhara" else {upstream}
        if dependencies & counted:
            reasons.append({"source_id": source, "reason": "overlapping_upstream_for_comparison"})
            continue
        counted.update(dependencies)
        representatives[upstream] = item
    comparisons = []
    if selected and selected.get("value") is not None:
        for upstream, item in representatives.items():
            if item is not selected and item.get("value") is not None:
                comparisons.append({
                    "source_id": item["source_id"], "upstream_id": upstream,
                    "difference": format(decimal(item["value"]) - decimal(selected["value"]), "f"),
                })
    return {"selected": selected, "independent_upstreams": list(representatives),
            "comparisons": comparisons, "excluded": reasons,
            "status": "selected" if found else "unavailable"}
