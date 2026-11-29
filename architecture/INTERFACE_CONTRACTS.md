# Interface contracts

## Checkpoint HTTP boundary

- `GET /api/overview` returns attributed comparative and global data, reviewed event summaries, capture ages and the owner-tool availability flag.
- `GET /api/market?days=30|90|365` returns only the allowlisted Brent series, with explicit null observations.
- `GET /api/owner/forecasts` lists bounded archived forecasts and known outcome scores. `POST /api/owner/research` searches stored evidence with one bounded query. `POST /api/owner/scenario` processes a bounded purchasing-power calculation in memory.
- Owner routes require a separately configured owner credential. JSON writes carry a same-origin custom header and all responses carry cache protections. HTTP responses expose stable status categories without traceback details.

Canonical envelope is JSON Schema Draft 2020-12 in `../schemas/record-v1.schema.json`. `kind` selects a strict payload and `schema_version` is 1. Preserve original evidence, stable record IDs, and additive storage migrations. Breaking formats need a new schema version and a documented migration. JSON monetary and quantitative values are canonical decimal strings to preserve precision. References are record IDs. Maintain authorization and referential integrity at persistence boundaries.

| Kind | Semantics |
|---|---|
| economic_observation | Period boundaries, observed value or explicit reason for missing, metric, unit, geography, revision and evidence |
| market_price, exchange_rate | Base asset, quote currency, Iranian denomination, venue/regime, timestamp, quote category, bid/ask/value, trading status, freshness and verification |
| news_article | Source locator, title, locale, publication time and citations |
| economic_event, political_event | Date of event and date first reported, actor, jurisdiction, event category and evidence |
| information_source | Publisher, access, default licensing, evidence and verification |
| economic_hypothesis | Testable mechanism, falsification rule, status and competing explanations |
| research_finding | Method, result, finding class and limitations |
| forecast | Creation and as-of cutoff, information availability, target, unit, horizon, model/version, assumptions, uncertainty and invalidation |
| actual_outcome | Target, target period, publishing time, revision, unit and value |
| forecast_evaluation | Forecast and outcome references, origin cutoff, scoring time, policy and named metrics (nullable if undefined) |
| source_citation | Publisher locator, source record, retrieval time, content hash when available, original license |
| data_quality_assessment | Assessed record, flags, method, disposition and evaluation time |

All timestamp fields use Gregorian RFC 3339 with explicit offset, serialized as UTC by the pipeline. Tehran display uses IANA `Asia/Tehran`, with Persian calendar at the presentation boundary. Keep observation period, provider publication, retrieval and dataset revision independent. Use null when release time is unknown and treat latest-only data as ineligible for retrospective as-of replay. Comparison or aggregation requires matching target, unit, geography, interval and data vintage. Quote unit `IRR` is rial, `TOMAN` is a presentation denomination defined as 10 IRR in Phase 0. A bid and ask imply quote sides, with provenance and tradability carried separately. Phase 0 does not establish fillability.

## Implemented CLI boundary

`python -m iran_ekai collect --db PATH --start-year YYYY --end-year YYYY` reads WDI CPI inflation for IRN. Emits JSON on stdout and concise diagnostics on stderr. Exit 0 means a snapshot was persisted. Exit 2 reports a typed failure (`retrieval_error`, `invalid_data`, `storage_error` or `configuration_error`), without replacing a prior snapshot. Output names missing periods, latest available observation, freshness under a configurable annual threshold, latest year-to-year difference in percentage points when consecutive, payload SHA-256 and retained snapshot identifiers. SQLite stores each unique payload and immutable observations with retrieval runs, including repeat fetches. The raw upstream documents and timestamps are available to downstream review.

## Phase 0.1 domestic runs

`collect-domestic` emits the Phase 0.1 run bundle with `status`, `run_id`, `retrieved_at`, `snapshot_sha256`, `records` and `context`. Each record follows the original versioned schema. The bundle's context identifies source classification, source and publication timing, physical unit, data rights and adapter-specific retrieval state. Store context atomically with the payload and canonical records. Each exchange fetch has an independent citation and raw checksum. Only positive-volume completed trade rows confirm recent activity. A fresh book alone confirms neither trade activity nor current venue status. A book without publisher timestamp stays freshness unknown. The CLI cannot promote a comparative source to domestic.

## Phase 0.2 temporal boundary

`memory_series` holds immutable definitions for source, native unit, frequency, regime and methodology. `memory_batch` stores fixed URL, capture clock and SHA-256 with optional raw bytes. `memory_observation` stores one version of a series period as it became known at `known_at`. Current values never overwrite earlier observations. Duplicate equal records preserve the earliest clock. Query cutoffs require both known data and a completed period, with no speculative release time. Use separate series IDs for incompatible unit or methodology changes.

`memory_event` stores structured validated event revisions. Supporting and contradictory evidence have independent observed clocks. `announced_date` or `effective_date` preserves verified local calendar dates when clock precision is missing. A planned interval cannot set actual execution. Phase 0.1 CPI inputs bridge by exact run identity and raw/source provenance. Comparative import requires explicit opt-in.
