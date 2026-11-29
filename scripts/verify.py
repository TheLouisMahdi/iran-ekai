"""Verify the extracted Phase 0 project without network or active credentials."""

import ast
import csv
import hashlib
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

from iran_ekai.contracts import validate, validator
from iran_ekai.pipeline import Settings

ROOT = Path(__file__).resolve().parents[1]


def read_json(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify_registry():
    registry = read_json("data/data_sources.json")["sources"]
    source_probes = read_json("evidence/source_probes.json") | read_json("evidence/phase01/access_probes.json")
    identifiers = [source["source_id"] for source in registry]
    check(len(set(identifiers)) == len(identifiers), "duplicate registry source")
    required = {
        "source_id", "name", "url", "categories", "languages", "access_method", "api_availability",
        "authentication", "historical_coverage", "update_frequency", "units",
        "reliability_considerations", "known_restrictions", "license_and_usage",
        "verification_status", "probe_id", "probe_http", "references",
    }
    for source in registry:
        check(required <= source.keys(), f"invalid source fields {source['source_id']}")
        probe = source_probes[source["probe_id"]]
        check((source["url"], source["probe_http"]) == (probe["url"], probe["result"].split("\t")[0]),
              f"probe mismatch {source['source_id']}")
    verified = [s["source_id"] for s in registry if s["verification_status"] == "LIVE_INTEGRATION_VERIFIED"]
    check(set(verified) == {"worldbank-wdi", "nobitex", "wallex", "tabdeal"}, "unexpected verified integrations")
    return len(registry)


def verify_requirements():
    matrix = ROOT / "requirements/REQUIREMENTS_MATRIX.csv"
    with matrix.open(newline="", encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    ids = [row["requirement_id"] for row in rows]
    decisions = {f"D-{i:03}" for i in range(1, 24)}
    checks = (ROOT / "architecture/TEST_PLAN.md").read_text(encoding="utf-8")
    agents = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
    check(len(set(ids)) == len(ids), "duplicate requirement")
    check(decisions == {row["owner_decision"] for row in rows if row["owner_decision"]},
          "owner decision mismatch")
    for row in rows:
        check(all(f"| {method} |" in checks for method in row["verification"].split(" / ")),
              f"undefined verification for {row['requirement_id']}")
        if row["owner_decision"]:
            check(f"- {row['owner_decision']} {row['requirement']}" in agents,
                  f"AGENTS owner decision mismatch {row['owner_decision']}")
    check("iran'eka'i" in agents and "Intelligence Beyond Economics." in agents, "identity mismatch")
    return len(rows)


def verify_live_evidence(schema):
    raw = (ROOT / "evidence/worldbank_live_raw.json").read_bytes()
    live = read_json("evidence/worldbank_live_run.json")
    records = read_json("evidence/worldbank_live_records.json")
    digest = hashlib.sha256(raw).hexdigest()
    check(live["payload_sha256"] == digest, "live payload hash mismatch")
    citations = [r for r in records if r["kind"] == "source_citation"]
    observations = [r for r in records if r["kind"] == "economic_observation"]
    check(len(citations) == 1 and len(observations) == live["observations"], "live record count mismatch")
    check(citations[0]["payload"]["content_sha256"] == digest, "raw evidence citation hash mismatch")
    latest = max((r for r in observations if r["payload"]["value"] is not None),
                 key=lambda r: r["payload"]["period_end"])["payload"]
    check((latest["period_end"][:4], latest["value"]) == (str(live["latest"]["year"]), live["latest"]["value"]),
          "live latest mismatch")
    for record in records:
        validate(record, schema)
    return len(records)


def verify_phase01(schema):
    outcomes = read_json("evidence/phase01/live_runs.json")
    check(len(outcomes) == 16, "incomplete Phase 0.1 live run suite")
    for name, proof in outcomes.items():
        check(proof["exit_code"] == 0, f"failed historical evidence for {name}")
        out = proof["output"]
        storage = proof["storage_checks"]
        check(storage["sqlite_integrity"] == "ok" and storage["foreign_key_violations"] == 0
              and storage["payload_digest_matches"], f"invalid storage evidence for {name}")
        if name == "wdi":
            check(out["source"] == "worldbank-wdi", "legacy WDI evidence source mismatch")
            continue
        check(storage["context_matches"] and storage["response_hashes_match_all_citations"],
              f"invalid provenance evidence for {name}")
        manifest = out["observation_manifest"]
        check(manifest["original_record_count"] == storage["stored_record_count"] and
              sum(manifest["kind_counts"].values()) == storage["stored_record_count"] and
              re.fullmatch("[0-9a-f]{64}", manifest["original_records_sha256"]) is not None,
              f"original evidence manifest mismatch for {name}")
        citation_ids = {r["id"] for r in out["records"] if r["kind"] == "source_citation"}
        check(len(citation_ids) == len(out["records"]) == manifest["kind_counts"]["source_citation"] and
              manifest["values_omitted"] == storage["stored_record_count"] - len(citation_ids),
              f"retained evidence mismatch for {name}")
        for record in out["records"]:
            validate(record, schema)
    check(outcomes["mehr"]["output"]["context"]["classification"] == "official_statistics_republication",
          "republication must remain secondary")
    check(all(outcomes[s]["output"]["context"]["trade_activity"] == "recent_execution_observed"
              for s in ("nobitex", "wallex", "tabdeal")), "missing recent public trade execution evidence")
    blocked = read_json("evidence/phase01/sci_direct_cli.json")
    check(blocked["exit_code"] == 2 and not blocked["db_created"], "original SCI blocker mismatch")
    validator(ROOT / "schemas/consumer-price-v1.schema.json")
    return len(outcomes)


def verify_phase02():
    from iran_ekai.events import validate
    from iran_ekai.memory import instant

    base = "evidence/phase02/"
    history = read_json(base + "history_live.json")
    check(history["sqlite_integrity"] == "ok" and history["foreign_key_violations"] == 0
          and history["raw_hashes_verified"], "Phase 0.2 SQLite evidence invalid")
    check(len(history["series"]) == 9 and len(history["runs"]) == 15
          and all(r["status"] == "stored" for r in history["runs"]), "historical evidence incomplete")
    check(sum(r["n"] for r in history["series"].values()) == 28819, "wrong live row count")
    reparse = read_json(base + "reparse.json")
    check([(p["sha256"],p["rows"]) for p in reparse] ==
          [(p["sha256"],p["rows"]) for p in history["runs"]], "historical reparse differs")
    proof = read_json(base + "brent_archive.json")
    csv_path = ROOT / "data/phase02/eia-brent-via-fred.csv"
    check(hashlib.sha256(csv_path.read_bytes()).hexdigest() == proof["sha256"], "Brent archive hash mismatch")
    events = read_json("data/phase02/iran-events.json")
    check(len({e["id"] for e in events}) == 12, "event seed size or ID mismatch")
    for event in events:
        seen = max(instant(s["observed_at"]) for s in event["supporting"]+event["contradictory"])
        validate(event, seen)
    c = read_json(base + "cli_checks.json")
    check(all(row["exit"] == 0 for row in c.values()), "analytical CLI evidence contains failures")
    check(c["strict_replay"]["output"]["status"] == "insufficient_sample"
          and c["strict_replay"]["output"]["baseline_n"] == 0, "replay leak")
    check(c["scheduler_first_tick"]["output"]["jobs"][0]["rows"] == 7
          and c["scheduler_second_tick"]["output"]["attempted"] == 0, "scheduler evidence invalid")
    check(len(c["cpi_import"]["output"]["series"]) == 6, "secondary CPI evidence invalid")
    print("Verified Phase 0.2 evidence for 15 source captures, nine series, 12 events and strict replay.",flush=True)


def verify_workflow_pins():
    # The evidence manifest records the original pins. The workflows carry the current pins.
    workflows = ROOT / ".github/workflows"
    for workflow in sorted([*workflows.glob("*.yml"), *workflows.glob("*.yaml")]):
        for match in re.finditer(r"^\s*(?:-\s+)?uses:\s*(\S+)", workflow.read_text(encoding="utf-8"), re.M):
            action = match.group(1).strip("'\"")
            if action.startswith("./"):
                continue
            check(re.fullmatch(r"[^@\s]+@[0-9a-f]{40}", action) is not None,
                  f"{workflow.name}: external action must use a full commit SHA: {action}")


def verify_project():
    schema = validator(ROOT / "schemas/record-v1.schema.json")
    example = Settings.read(ROOT / "config/pipeline.example.toml")
    check(Settings.read() == example, "configuration example diverges from defaults")
    project = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    check(project["dependencies"] == [], "unexpected runtime dependency")
    for folder in ("src", "scripts", "tests"):
        for source in (ROOT / folder).rglob("*.py"):
            ast.parse(source.read_text(encoding="utf-8"), filename=str(source))
    count = verify_registry()
    requirements = verify_requirements()
    records = verify_live_evidence(schema)
    domestic_runs = verify_phase01(schema)
    verify_phase02()
    verify_workflow_pins()
    print(f"Verified project syntax, registry ({count}), requirements ({requirements}), "
          f"contracts ({len(schema.schema['$defs'])}), live records ({records}), configuration, CI pins and Phase 0.1 live evidence ({domestic_runs} runs).",
          flush=True)
    return subprocess.run([sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests", "-v"],
                          cwd=ROOT, check=False).returncode


if __name__ == "__main__":
    sys.exit(verify_project())
