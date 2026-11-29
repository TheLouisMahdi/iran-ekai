"""Export the redistribution-cleared comparative archive for the public pilot."""

import argparse
import json
from operator import itemgetter
from pathlib import Path

from iran_ekai.pipeline import COUNTRY, INDICATOR, LICENSE, PUBLISHER, SOURCE, normalize, request_url
from iran_ekai.timebase import utc

HERE = Path(__file__).resolve().parent
EVIDENCE = HERE.parents[1] / "evidence"
OUTPUT = HERE / "snapshot.json"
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


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the immutable published data bundle")
    args = parser.parse_args()
    result = json.dumps(export(), ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != result:
            parser.exit(1, "Public archive differs from the reviewable export. Regenerate the snapshot.\n")
    else:
        OUTPUT.write_text(result, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
