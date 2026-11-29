# System architecture

## Verified checkpoint topology

The working app is one Python and SQLite system of record. CLI collectors and bounded research lanes feed the store. SQL-derived summaries reach the loopback dashboard through read-only endpoints. Forecast candidates are issued and evaluated with the same temporal store. The calculator is a distinct authenticated endpoint and its request is evaluated in memory. The local Workers pilot is an attributed snapshot export for runtime feasibility. D-023 gates external deployment behind private access.

Design direction is a modular monolith. The eight logical subsystem identifiers persist across deployment options. Phase 0 runs a Python CLI and explicit modules. A future lightweight web edge may serve approved snapshots and forward authenticated workflows. Run heavyweight offline experiments only on an eligible environment. Keep CI separate from operational scheduling.

| Subsystem | Block / component | Inputs and processing | Output / interface | Dependency and failure behavior | Implementation and verification |
|---|---|---|---|---|---|
| SYS-01 Intelligence | COL / source registry, fetch and parser | Review rights, fetch allowlisted feeds, validate and normalize fields | Versioned evidence and observations | Source or network failure emits failed job, retains prior snapshot | `pipeline.py`, registry, T-PIPE, T-LIVE |
| SYS-02 Knowledge | KNO / snapshot, citation ledger, later retrieval | Append source bytes and metadata, classify and index permitted material | As-of query and record IDs | Data collision is rejected, missing evidence is explicit | SQLite slice, contracts, T-PIPE and T-SCHEMA |
| SYS-03 Reasoning | ANA / deterministic functions, future models | Unit-aware calculations, models trained on time-eligible vintages | Metrics, indicative valuations, forecasts | Abstain on invalid input, return provisional data when stale | `economics.py`, `valuation.py`, T-UTIL and T-USDT |
| SYS-04 Decision and risk | POL / policy, scenario and advisory | Combine owner context, quantitative outputs and evidence under access rules | Cited options, uncertainty and abstentions | Fail closed on authorization, incomplete suitability or disallowed actions | Advisory proposed, T-PRIVATE, T-ADVICE |
| SYS-05 Application | APP / reader and owner views | Read authorized snapshots, collect private owner requests | Unified Persian/English RTL-responsive UI | Show freshness and upstream status, withhold owner data from public responses | Proposed, T-UI and T-PRIVATE |
| SYS-06 Scientific learning | SCI / hypotheses, experiment and scoring | Archive candidate claims, freeze cutoff, compare forecasts to outcomes | Durable experiment reports and model change proposals | Record invalidated, negative and inconclusive experiments | Contracts now, evaluation runner proposed, T-SCI |
| SYS-07 Engineering | ENG / change proposal and review | Review dependencies and suggest patches in isolated environment | Owner-reviewed pull requests with tests | Treat external code as untrusted, no self-merge or production privileges | Policy only, T-CHANGE |
| SYS-08 Infrastructure | OPS / CLI, storage, future identity and scheduling | Validate configuration, persist atomically, enforce quotas and permissions | Logs, run state and durable snapshots | Retry transient reads, preserve state on failure, shut off at quotas | CLI/SQLite slice, T-PIPE, T-OPS |

```mermaid
flowchart TD
  A["Allowlisted publishers"] --> B["Validate and normalize"]
  B --> C["Versioned source snapshots"]
  C --> D["Analysis and evaluation"]
  D --> E["Review and access policy"]
  E --> F["Approved public outputs"]
  E --> G["Authenticated owner outputs"]
  H["Private owner context"] --> G
  D --> I["Forecast and outcome history"]
  I --> D
```

## Trust boundaries

- Publisher HTML, PDFs, text fragments, repositories and model responses are untrusted. Phase 0 fetches only the allowlisted WDI indicator using HTTPS, rejects redirects, caps payloads and separates data from instructions.
- Later ingestion uses per-source budgets, terms review, network egress allowlists, isolated parsers and least-privilege jobs. No external text or model output may assign permissions, run code, open arbitrary URLs, or change production. Models propose structured and cited outputs for deterministically authorized workflows.
- Public exports are explicit and scrubbed. Use separate storage credentials and access policies for private records. No owner records, prompts or secrets in public Git, logs, artifacts, browser telemetry or free shared model endpoints.
- Owner-approved deployments require protected rules or equivalent manual merge/release controls, pinned dependencies, audit trail and isolated CI. Untrusted PRs run with no secrets and read-only repository permissions.
- Provider compatibility, uptime and disaster recovery are unverified. See `../research/FEASIBILITY_REPORT.md`.

## Verification chain

System definition → SYS-01/COL/World Bank → fetch and normalizer → SQLite snapshot and output → T-PIPE/T-LIVE.  
System definition → SYS-03/ANA/USDT proxy → typed quote/status objects → indicative band and divergence → T-USDT.

## Phase 0.1 domestic data path

SYS-01/COL uses source-specific adapters on the shared bounded HTTPS and SQLite persistence seams. D-019 assigns domestic authority by scope. A licensed primary SCI artifact is the preferred input for CPI, with a checksum-bound manifest. Mehr is an explicitly requested attribution route carrying the original producer and secondary publisher separately. Legacy WDI is comparative. Exchange trade records and indicative aggregates use different regimes, quote types and freshness clocks. SYS-02 stores domestic context in a table tied to the collection run. Its metadata supplements the original 14 v1 canonical record types.

```mermaid
flowchart TD
    A["Information scope"] --> B["D-019 source policy"]
    B --> C["Iranian primary data"]
    B --> D["Comparative and global data"]
    C --> E["Validate time, unit and provenance"]
    D --> E
    E --> F["Snapshot and canonical records"]
    E --> G["Unavailable or disputed evidence"]
```

## Phase 0.2 historical memory

SYS-01 collects source-scoped history or imports reviewed older publications. SYS-02 appends source capture hashes and period versions. Dated event evidence has its own evidence clock. SYS-03 reads observations and events at explicit cutoffs and computes descriptive relationships. The event date can anchor a window. Provider receipt controls inclusion. SYS-08 keeps durable incremental job state, attempt logs and per-host quotas, with an external timer integration left for eligible deployment.

```mermaid
flowchart TD
    A["Historical market feeds"] --> B["Dated observations"]
    C["Reviewed source notices"] --> D["Event revisions"]
    B --> E["Cutoff queries"]
    D --> E
    E --> F["Window and lag analysis"]
    E --> G["Insufficient evidence"]
```
