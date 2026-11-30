"""Export the redistribution-cleared comparative archive for the public pilot."""

import argparse
from collections import defaultdict
from decimal import Decimal
from hashlib import sha256
import json
from operator import itemgetter
from pathlib import Path

from iran_ekai.pipeline import COUNTRY, INDICATOR, LICENSE, PUBLISHER, SOURCE, normalize, request_url
from iran_ekai.history import eia
from iran_ekai.timebase import utc

HERE = Path(__file__).resolve().parent
EVIDENCE = HERE.parents[1] / "evidence"
OUTPUT = HERE / "snapshot.json"
BRENT_OUTPUT = HERE / "brent-monthly.json"
START_YEAR, END_YEAR = 2020, 2025


def export() -> dict:
    run = json.loads((EVIDENCE / "worldbank_live_run.json").read_text(encoding="utf-8"))
    url = request_url(START_YEAR, END_YEAR)
    raw = (EVIDENCE / "worldbank_live_raw.json").read_bytes()
    digest, revision, observations, records = normalize(
        raw, start_year=START_YEAR, end_year=END_YEAR, retrieved_at=utc(run["retrieved_at"]), url=url
    )
    archived = json.loads((EVIDENCE / "worldbank_live_records.json").read_text(encoding="utf-8"))
    by_id = itemgetter("id")
    if sorted(records, key=by_id) != sorted(archived, key=by_id):
        raise ValueError("Archived records differ from normalized WDI payload")
    if (
        run["payload_sha256"], run["dataset_revision"], run["url"], run["source"], run["license"]
    ) != (digest, revision, url, SOURCE, LICENSE):
        raise ValueError("Archived run differs from expected source and normalized evidence")
    if set(observations) != set(range(START_YEAR, END_YEAR + 1)):
        raise ValueError("Archived WDI snapshot has incomplete year coverage")
    return {
        "schema_version": 1,
        "scope": "comparative_archive",
        "indicator": INDICATOR,
        "geography": COUNTRY,
        "unit": "percent",
        "source": SOURCE,
        "publisher": PUBLISHER,
        "license": LICENSE,
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "citation_url": url,
        "payload_sha256": digest,
        "revision": revision,
        "retrieved_at": run["retrieved_at"],
        "availability_status": "latest_only",
        "observations": [{"year": year, "value": value} for year, value in sorted(observations.items())],
    }


def export_brent() -> dict:
    proof = json.loads((EVIDENCE / "phase02/brent_archive.json").read_text(encoding="utf-8"))
    raw = (HERE.parents[1] / "data/phase02/eia-brent-via-fred.csv").read_bytes()
    if sha256(raw).hexdigest() != proof["sha256"]:
        raise ValueError("Captured EIA bytes differ from the recorded digest")
    series, points, _ = eia(raw, proof["retrieved_at"])
    months = defaultdict(list)
    for point in points:
        if point.value is not None and points[0].period[:7] < point.period[:7] < proof["retrieved_at"][:7]:
            months[point.period[:7]].append(Decimal(point.value))
    return {"schema_version": 1, "series": proof["dataset"], "unit": series.unit,
            "producer": proof["producer"], "distributor": proof["distributor"], "retrieved_at": proof["retrieved_at"],
            "availability_status": "latest_only", "payload_sha256": proof["sha256"], "source_url": proof["url"],
            "terms": proof["terms"], "periods": [{"month": month, "average": str((sum(values) / len(values)).quantize(Decimal("0.01"))),
                                                "observations": len(values)} for month, values in sorted(months.items())]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the immutable published data bundle")
    args = parser.parse_args()
    for path, dataset in [(OUTPUT, export()), (BRENT_OUTPUT, export_brent())]:
        result = json.dumps(dataset, ensure_ascii=False, indent=2) + "\n"
        if args.check:
            if path.read_text(encoding="utf-8") != result:
                parser.exit(1, f"{path.name} differs from the reviewable export. Regenerate the snapshots.\n")
        else:
            path.write_text(result, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
