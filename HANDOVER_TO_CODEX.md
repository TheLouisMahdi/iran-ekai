# Handover to Codex

**iran'eka'i**  
Intelligence Beyond Economics.

Start with [current task](CURRENT_TASK.md), [acceptance](FINAL_ACCEPTANCE_REPORT.md) and [next actions](NEXT_ACTIONS.md). The later D-023 instruction governs current private visibility. Older phase instructions below describe the inherited baseline and remain useful for provenance.

## Objective and owner requirements

Build a single evidence-based Iranian economic intelligence and personalized advisory product. Preserve D-001 through D-019 verbatim in [AGENTS.md](AGENTS.md) and the [requirements matrix](requirements/REQUIREMENTS_MATRIX.csv). They cover zero mandatory fees, laptop independence, GitHub-first development and one public repository, comprehensive Iranian economics, autonomous evidence-based research and adaptation, one bilingual application, minimum dependencies, private owner features, supervised self-improvement, authorized provisioning, engineering authority, evidence-based acceptance and the official identity. Transaction execution is outside the system boundary. Production changes remain owner-approved.

The source architecture instruction was the user-supplied file `SYSTEM_ARCHITECTURE_FA (1)(2).md`. Its byte hash is in [input provenance](evidence/INPUT_PROVENANCE.md). The project maps System → Subsystem → Block → Component → Implementation → Verification. Treat [architecture](architecture/SYSTEM_ARCHITECTURE.md), [decisions](architecture/DECISION_LOG.md), [tests](architecture/TEST_PLAN.md) and [interfaces](architecture/INTERFACE_CONTRACTS.md) as the continuation baseline. The eight subsystem IDs are logical modules, with production layout still gated.

## Reproduce the verified paths

Seed a virtual environment and install from the archive. Run the PowerShell 7 commands in the [README](README.md) from the inner `iran-ekai` directory. In a Linux environment use the same arguments with the venv's `bin/python`. Tests are network-independent after installing the optional validation extra. A live collection is a separate run and requires reachable WDI.

| Entry point | Purpose / boundary |
|---|---|
| `python -m iran_ekai collect --db ./iran-ekai.sqlite --start-year 2020 --end-year 2025` | Live public HTTPS request, WDI page validation, Decimal normalization, SQLite archive and provenance-aware descriptive result |
| `python -B scripts/verify.py` | Schema meta-check, archived live record validation, units math and route tests, configuration, registry and requirements checks |
| `src/iran_ekai/pipeline.py` | HTTP fetch, invariant route, response budget/retries, normalize, persist, analyse |
| `src/iran_ekai/contracts.py`, `schemas/record-v1.schema.json` | Versioned records and validator. Phase 0 persists WDI reference kinds. Other kinds tested synthetically. |
| `src/iran_ekai/economics.py`, `timebase.py` | Unit, fiscal/time, returns/risk and scoring utilities |
| `src/iran_ekai/valuation.py` | Verified quote inputs to direct/AED indicative bands and route divergence. Research math, no trade actions. |
| `.github/workflows/verify.yml` | Read-only test workflow with upstream commit pins. Hosted GitHub run pending. |

Measured test count, dependencies, clean-extraction checks and the live collector result are recorded in [verification](evidence/VERIFICATION.md). The live evidence run used the official WDI route for IRN, 2020 through 2025, and produced six canonical annual inflation observations. The archived run JSON carries the retrieval time, payload hash, source license, annual freshness policy and change from preceding year in percentage points. Canonical records preserve `latest_only` and a null publisher availability timestamp. Never use these current-revision records to prove historical forecast performance.

## Carry forward research decisions

- Consider Workers Free plus D1 for a measured low-volume public pilot, with explicit eligibility, origin reachability, hard-cap quotas and backup. GitHub Actions stays CI and eligible project automation. GitHub Pages can host compliant public docs. Continue with deterministic intelligence when inference is unavailable.
- Python and SQLite are the verified Phase 0 stack. Use llama.cpp and Qwen3-4B as the first optional owner-machine comparator, conduct independent Persian financial QA and measure memory, throughput, unit correctness and citation accuracy. Evaluate WebLLM for optional user-present inference. No model benchmark or licensed account access was performed.
- Prefer WDI and other first-party statistics with explicit provenance and reuse terms. The Iranian data registry separates accessible webpages, indexed previews, blocked runtime access, payload tests and the single exercised integration. Keep domestic vendor data disabled until a targeted licensing and access audit. USDT research cites observed venue announcements from distinct incidents. Use proxies only with verified regimes, denominations, quote-side evidence, as-of eligibility and timestamp alignment.
- Defer a dedicated graph DB, separate vector service, mandatory free hosted inference, broad crawling and heavyweight agent orchestration until workload and retrieval evidence justify them. See research component classes and the decision log for choice records.

## Next engineering steps

1. Resolve public release license and repository ownership, then use the pinned verification workflow. Follow [owner actions](OWNER_ACTIONS_REQUIRED.md) for account and service setup.
2. Run the measured laptop-off deployment pilot on an eligible Free provider. Verify source access, quota exhaustion, alerts, backups and zero billed service cost. Keep future deployment and credentials gated.
3. Validate a first domestic macro bulletin feed and independent open-market quote source with confirmed permissions, runtime access and appropriate observation metadata. Add a source-specific adapter, contract checks and fixtures only after eligibility. Index vintages and use structured state for failure visibility.
4. Start the forecast lab with replayable cutoff-aware data and naive baselines. Add dated experiment and outcome tables, first-release and revised scoring, calibration and results by regime. Keep statistical forecasts distinct from indicative values and narratives.
5. Introduce the public and private web surfaces under one identity after owner authorization isolation is tested. Keep anonymous clients and untrusted inputs away from credentials, owner data and code execution. Bring model-based aids and autonomous PR proposals online only after the related test gates pass.

## Open questions and dependencies

Hosting operator and jurisdictions, production SLO and workload, alert rules, licensed market feeds, Persian retrieval/model quality, hosted private storage and auth, project license and personalized advisory deployment remain unresolved. See [state](PROJECT_STATE.md), [status](IMPLEMENTATION_STATUS.md) and [limitations](KNOWN_LIMITATIONS.md). Runtime uses Python standard library and SQLite. Schema validation is an optional dev dependency with focused format validators. No account or secret is required locally. Published data and dependency notices are in [license notes](LICENSE_NOTES.md).

## Phase 0.1 continuation

D-019 updates the authority ordering above. Preserve the World Bank CLI and tests as the secondary comparative/reference route. Use `collect-domestic` for approved SCI PDF/XLSX originals or authorized imports, explicit opt-in Mehr republication, Nobitex/Wallex/Tabdeal public USDT, and NerkhAra market estimates. See the [current README](README.md). No branch, repository or deployment was changed remotely.

| Phase 0.1 entry | Scope |
|---|---|
| `domestic.py`, `source_policy.py` | Explicit CLI source routing, D-019 policy and same-series comparison with upstream deduplication |
| `sci.py`, `persian.py` | SHA-bound file intake and parser, SCI-attributed article extraction, calendars, native digits, Tehran clocks |
| `iran_market.py`, `nerkhara.py` | Public observed venue trades and separately indicative market estimates |
| `domestic_records.py`, `pipeline.py` | Reused read/persist primitives with a run-scoped SQLite metadata table |
| `schemas/consumer-price-v1.schema.json` | Future consented, provenance-aware basket observations, no index implementation |
| [Phase 0.1 evidence](evidence/phase01/VERIFICATION.md) | Actual collector, parser and packaging checks |
| [Integration report](research/DOMESTIC_SOURCE_INTEGRATION.md) | Fixed routes, source restrictions, GitHub inspections and narrower follow-up |

The three documented venues yielded recent executions at their evidence timestamps. Queried Wallex and Tabdeal books carry no publisher timestamp. NerkhAra yielded eleven indicative estimates including derived AED/EUR. The live CPI evidence is a secondary Iranian republication for Mehr 1405. The upstream SCI original, base and official clock still need verification.

Next implement against a reviewed real SCI original first, then add latest official source collection and archived revision handling. Review domestic provider rights and eligible runtime ingress. Clear trade/volume units and venue state for historical candles before augmenting prediction datasets. Keep legal and uptime gates from Phase 0. Do not deploy through circumvented egress or add a mandatory owner laptop dependency.

## Phase 0.2 continuation

D-019 remains active. The original WDI and Phase 0.1 adapters and evidence remain in the archive. See [measured historical report](research/HISTORICAL_ECONOMIC_MEMORY.md) and [Phase 0.2 evidence](evidence/phase02/VERIFICATION.md).

| Entry | Use |
|---|---|
| `history.py` | Bounded historical adapters for domestic estimates, Wallex OHLC, EIA/FRED and Pink Sheet |
| `memory.py` | Durable series, immutable raw capture, versioned observations and as-of queries |
| `events.py` and `data/phase02/iran-events.json` | Twelve dated evidence-backed event records and correction handling |
| `analysis.py` | Adjacent returns, rolling volatility, paired lead-lag, event baselines and historical analogue rankings |
| `cpi_memory.py` | Bridge the exact Phase 0.1 CPI run with source metadata and independent receipt timestamp |
| `scheduler.py` and `config/history_scheduler.example.toml` | Persistent leases, quotas, incremental windows, recovery and source freshness |
| `memory_cli.py` and [README](README.md) | Reproduce live collection, run analyses and import the attributed offline dataset |

Next obtain an authorized original SCI workbook/PDF and test against genuine release bytes, with base and date. Add permitted multi-venue candle interfaces only after verifying native prices, clocks, retention limits and legal terms. Build contemporaneous archives before claiming historical forecasts or event effects. Extend verified primary CBI, budget, regulator and regional event sources. Deploy the one-shot scheduler only on an eligible persistent host with measured egress and backup. Keep the owner laptop optional and GitHub Actions limited to allowed CI.
