# Implementation status

## Operational checkpoint

| Area | Status | Verified scope |
|---|---|---|
| Browser console and calculator | PARTIALLY_IMPLEMENTED | Local Edge en/fa, mobile-size layout, EIA/WDI and event evidence, local owner scenario access controls |
| Research and knowledge | PARTIALLY_IMPLEMENTED | Two live monitored Crossref topics and bilingual retrieval with provenance |
| Forecasting and learning | PARTIALLY_IMPLEMENTED | Durable point-forecast baselines, strict replay and descriptive score evidence |
| USDT | PARTIALLY_IMPLEMENTED | Real-source context and explicit abstention on unsynchronized valuation inputs and unverified reopening |
| Inference | PARTIALLY_IMPLEMENTED | Loopback model benchmark and provider interface; quality approval and hosted access pending |
| Infrastructure | BLOCKED | Private GitHub and tested local Worker/recovery; authorized eligible private hosting remains pending |

## Phase 0 baseline matrix

Status applies only to the named scope and evidence. `VERIFIED` means the claimed behavior was exercised on the recorded environment. Production acceptance remains a distinct milestone.

| ID | Work item | Status | Evidence or open gate |
|---|---|---|---|
| WP-01 | Feasibility, infrastructure, Persian model options and quantitative research | RESEARCH_COMPLETED | Current documentation references and scoped pilot plan in research/FEASIBILITY_REPORT.md |
| WP-02 | GitHub and component evaluation | RESEARCH_COMPLETED | research/OPEN_SOURCE_COMPONENTS.md and evidence/component_probes.json |
| WP-03 | Iranian source registry and runtime probes | VERIFIED | 24 source records with HTTP results. Only WDI has a verified implemented collector. |
| WP-04 | Definition and architecture | VERIFIED | Requirements review, owner decisions and verification links checked. Future deployment topology remains proposed. |
| WP-05 | v1 portable schemas and validation | VERIFIED | T-SCHEMA exercises all 14 kinds, invalid fields/semantics and the archived live records. |
| WP-06 | Economic and freshness utilities | VERIFIED | T-UTIL standard library Decimal and timestamp tests |
| WP-07 | Event research and USDT proxy code | VERIFIED | U1-U12 evidence, T-USDT deterministic test routes. Historic performance is unverified. |
| WP-08 | WDI retrieval to SQLite to structured analytics | VERIFIED | T-PIPE, T-LIVE, worldbank_live_run.json and raw/normalized snapshot |
| SYS-01 | Additional domestic and OSINT adapters | PARTIALLY_IMPLEMENTED | Generic foundations and WDI only. Source-specific parsers, data rights and access are pending. |
| SYS-02 | Persistent evidence layer and knowledge retrieval | PARTIALLY_IMPLEMENTED | SQLite snapshot and citations. Search, private and relationship store remain proposed. |
| SYS-03 | Data-backed forecasts, optional LLM | PROPOSED | Contracts and deterministic arithmetic verified. Model benchmarks and vintage datasets open. |
| SYS-04 | Advisory and risk policy | NOT_STARTED | No suitability, owner data processing or advisory execution. |
| SYS-05 | Unified application and owner administration | NOT_STARTED | Scope and identity agreed. Access, UI and model integration remain future. |
| SYS-06 | Scientific learning and experiments | PROPOSED | Hypothesis, findings, forecast, outcome and scoring contracts. Forecast method and test plan only. |
| SYS-07 | Autonomous engineering proposals | NOT_STARTED | Software improvement and production approval boundaries specified. |
| CI | GitHub Actions read-only verification | VERIFIED | All four private GitHub jobs passed for the update. Workflows retain full SHA pins. [Run](https://github.com/TheLouisMahdi/iran-ekai/actions/runs/46284234474) |
| SYS-08 | Laptop-independent pilot | BLOCKED | Eligible owner service, tested deployment and SLO/billing evidence pending. Local storage and CLI verified. |
| R-002/R-005/R-015 | Full zero-cost autonomous production acceptance | BLOCKED | Verify eligibility, quota budgets, targets, privacy, uptime and recovery on an operational pilot first. |

## Phase 0.1

| ID | Work item | Status | Evidence or open gate |
|---|---|---|---|
| D-019 | Domestic priority and no international substitution | VERIFIED | Policy tests and comparative WDI regression |
| A1 | SCI original collector and authorized file intake | PARTIALLY_IMPLEMENTED | PDF and Excel fixtures pass. Origin route blocked and no authorized original validated yet. |
| A2 | Mehr CPI republication | VERIFIED | Six parsed official-attributed facts, publication metadata, source hash and SQLite round-trip |
| B1 | NerkhAra FX, gold, melted gold and coins | VERIFIED | 11 live indicative instruments. AED/EUR derived and upstream rights not confirmed for production. |
| B2 | Direct regulated/free-market or IME market route | BLOCKED | CBI rejection, IME timeout and TGJU/Bonbast licensing |
| C1 | Public USDT books/trades | VERIFIED | Three documented venue integrations with execution times and checked storage |
| C2 | Bitpin operational, official status ingestion and candles | PROPOSED | Bitpin payload probes, no production entitlement. No verified historical candle ingestion. |
| D | Consumer basket | PROPOSED | Marketplace probe research and v1 observation schema |
| T-IRAN | Persian processing, publication and market regressions | VERIFIED | Phase 0.1 verification evidence |

## Phase 0.2

| Work item | Status | Evidence |
|---|---|---|
| Historical market source ingestion | VERIFIED | 15 live captures across nine series and detailed access probes |
| Wallex scoped OHLCV | VERIFIED | 2,503 accepted daily candles and four quarantined off-grid times reported |
| Other domestic venue OHLC | BLOCKED | Nobitex 403 and Tabdeal candidate 404. Phase 0.1 spot adapters preserved. |
| Temporal observations and events | VERIFIED | 12 sourced events, revision and cutoff tests, duplicate reimport measured |
| Quantitative utilities | VERIFIED | Tested calculations and live-data descriptive queries, with strict replay abstention |
| Secondary domestic CPI bridge | VERIFIED | Live Mehr collection repeated and six series bridged |
| Original SCI CPI | BLOCKED | HTTP 503. Existing import preserved, real documents remain unavailable. |
| Collection scheduling foundation | VERIFIED | A live Wallex job stored seven rows, immediate follow-up skipped. Quota, expiry and retries tested. |
| Continuous hosted deployment | NOT_STARTED | Eligible provider, persistent shared store and timer remain to be verified. |
