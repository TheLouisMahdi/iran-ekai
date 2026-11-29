# Phase 0 verification

Executed 2026-11-29. [Dependency details](dependency_versions.json) record Python 3.12.14, the installed package versions and SQLite. The project was built and installed in a fresh virtual environment with the validation extra. `pip check` reported no broken requirements. This evidence covers local Linux execution. Windows/PowerShell and hosted Actions were not available for execution in this phase.

| Check | Expected result | Measured result |
|---|---|---|
| T-ID | Exact product identity and all owner decisions preserved | Automated match for brand and 18 decisions across AGENTS and the 34-row requirements matrix |
| T-SCHEMA | Validate all v1 kinds and reject malformed metadata, timestamp, forecasts and market quotes | 14 kinds tested. Seven actual WDI records validated, including six observations and one citation |
| T-UTIL | Correct Decimal calculations, units, missing data and UTC semantics | All utility test cases passed, including offset, staleness and signed returns |
| T-USDT | Direct and AED proxy bands and rejection of unusable legs | All quantitative fixtures passed. Inputs are synthetic and are used only by tests |
| T-PIPE | Bounded HTTPS, retries, validated normalization, explicit errors, safe repeat and rollback | Simulated transport, validation and transaction-failure tests passed. The live runs used the ordinary installed CLI |
| T-LIVE | Official public endpoint, normalized persistent observations and statements of limitations | Two exit-0 CLI runs for IRN CPI inflation, 2020 to 2025. Six observations and one citation, one distinct payload snapshot, two run rows, SQLite integrity OK, no foreign key violations |
| T-DATA | Provenance fields, qualified runtime claims and explicit licensing | 24 source records passed required-field and probe mapping checks. Only WDI is labeled as a verified integration |
| T-PACK | Source syntax, dependency/configuration check, reproducible install and safe clean extraction | Syntax parsed, tests passed in the isolated environment, sample and built-in config matched, CI pins matched upstream refs, archive CRC and file paths checked, and clean-extraction checks passed |
| T-OPS, T-PRIVATE, T-UI, T-ADVICE, T-SCI, T-CHANGE | Hosted and production acceptance | Pending. No hosting, region/owner account, private authorization, forecast replay, model or autonomous software run |

## Measured commands and outputs

- Local test entry point `python -B scripts/verify.py`. **36 passed**. See [test output](test_run.txt).
- Live command `python -B -m iran_ekai collect --db <temporary-path> --start-year 2020 --end-year 2025 --config config/pipeline.example.toml`, run twice. See the [first result](worldbank_live_run.json), [repeat and storage checks](worldbank_live_repeat.json), [raw bytes](worldbank_live_raw.json) and [canonical records](worldbank_live_records.json). Raw bytes match the SHA-256 in the run and citation.
- Registry observations are direct HTTPS probe outcomes from the execution environment, with indexed research preview where separately indicated. See [source probes](source_probes.json) and [Coinbase shape probe](coinbase_payload_probe.json). No authentication or market transaction took place.
- Review included primary citations and relevant license scopes. The World Bank dataset attribution is in the run evidence, registry and [license notes](../LICENSE_NOTES.md). Source code, licenses and model weights from evaluated repositories are referenced and were not bundled.
- Release scan checked common credential patterns, private key markers, temp/build artifacts, archive paths and local Markdown links. This is a packaging check. Threat-model and production penetration tests remain planned.

The live CPI output is the publisher's latest revision and includes no historical publication availability times. Phase 0 tests establish collector behavior and researcher reproducibility. The future advisory, production workload, uptime and zero billed cost require separate acceptance evidence.
