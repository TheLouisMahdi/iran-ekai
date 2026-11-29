# Configuration reference

## Checkpoint runtime

| Setting | Default or rule |
|---|---|
| `serve --db` | Required SQLite database path. Web reads use a read-only connection. |
| `serve --port` | 8170 on loopback. The reference server is intended for local review. |
| `IRAN_EKAI_OWNER_TOKEN` | Optional separately generated URL-safe value of 32–128 characters. Owner routes are disabled when absent. Supply it through a process environment, not a committed file. |
| `benchmark_models.py --port` | Local Ollama port. Model, context and token limits are explicit. |
| Workers AI | Use `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` and the explicit Free/public confirmation setting only after checking entitlement and routing. The adapter is for public evaluation. |

Authoritative built-in defaults are in `src/iran_ekai/defaults.toml`. `config/pipeline.example.toml` mirrors them. Pass a complete TOML `[pipeline]` table using `--config`. Unknown, missing and invalid keys fail before network access. No environment secrets or account credentials are required.

| Setting | Default | Unit and accepted range | Behavior |
|---|---|---|---|
| timeout_seconds | 15 | integer 1 to 60, seconds | Connect/read socket I/O timeout per attempt |
| attempts | 3 | integer 1 to 5 | Total network attempts, including the first |
| retry_backoff_seconds | 1.0 | decimal/number 0 to 30, seconds | Bounded exponential backoff and accepted numerical Retry-After as a floor |
| max_bytes | 262144 | integer 1 to 2097152, bytes | Maximum response body accepted |
| annual_max_age_days | 730 | integer 1 to 3660, days | Period-end lag rule for annual observations. This delivers a coarse freshness signal, with no historical availability inference |
| collect --db | required | writable SQLite path, with existing parent directory | Caller selects path. Source snapshots are appended and contents hashed |
| collect --start-year and --end-year | required | inclusive ordered integers from 1960, at most 100 years | Current WDI endpoint has one expected page. Use matching coverage for comparisons |

Route, country, indicator, unit, license and transient HTTP classification are adapter invariants. Redirects are rejected. Numeric Retry-After over 30 seconds and HTTP-date Retry-After stop the attempt so the next scheduler can defer appropriately. The CLI has bounded attempts and body size. Production schedulers should also enforce an outer job deadline. Maintain downstream stale/last-good handling for failed collection runs.

The valuation library takes max quote age, max observation skew, as-of instant and output denomination as call parameters. Choose per feed and regime. Defaults are deliberately left to the caller because publication clocks, liquidity and cadence differ. Test evidence timestamps are in UTC.

## Phase 0.1 source policy

`source_policy.toml` assigns source order per scope. A supplied `--policy` can change ordering within a role and freshness thresholds. WDI and IMF cannot be assigned to a domestic role. Select Mehr with explicit `--allow-republication`. Unknown, stale, rights-pending or incompatible observations stay out of current comparisons. Source IDs share a canonical upstream when they report the same producer. For quote comparison, pin a full series key including unit, regime, timestamp/window and calculation method.

| Policy | Default | Meaning |
|---|---|---|
| cpi_period_max_days | 45 | Age from the Solar Hijri month-end in Tehran. This never establishes that an unavailable newer official release does not exist. |
| trade_max_seconds | 300 | Age from source's executed trade time |
| book_max_seconds | 180 | Age from origin's order-book clock when supplied |
| indicative_max_seconds | 1200 | NerkhAra age from publisher's underlying last update |

For an authorized file, use `config/sci_manifest.example.json` as a shape reference and replace all placeholders with independently reviewed metadata and exact attachment SHA-256. `format` is `pdf` or `xlsx`. PDF mappings name 1-based page, exact row label and 1-based numeric field. Excel mappings use `sheet` and `cell` such as `B4`. Every mapping specifies `period` as Solar Hijri YYYY-MM, `metric` (`index`, `mom`, `yoy`, `avg12`), `group` and `region`. Use null for an unknown publication time and preserve the dated publication evidence. A source at the original host is a live direct retrieval. A local file run is labeled user-assisted and requires independently checking its origin and usage rights. Template examples contain placeholders intentionally.

Supply `--halt-notice` only after reviewing an applicable venue announcement, its instrument and time window. See `config/venue_restriction.example.json`. No price refresh depends on filling in an unknown exchange status.

## Phase 0.2 scheduler

`config/history_scheduler.example.toml` is read by `memory tick --config ...` and `memory health --config ...`. The scheduler processes due jobs once. Invoke it from an eligible timer. Native intervals use seconds and freshness uses age in UTC calendar days. `daily_requests_per_host` counts claimed requests on the shared SQLite database, `max_jobs_per_tick` bounds work and `lease_seconds` prevents a second launch in a running window. Transient failures retry at the next due time with bounded backoff. HTTP 429 pauses at least the configured normal interval or one hour. Future or missing period windows are retained as availability evidence.

Wallex needs `start` as an ISO date for backfill, `window_days` 1 to 366, and `backfill_interval_seconds`. On success the examined cursor advances through the requested end even if a gap was reported. Near current time, it rereads the available overlap for revisions. Default host quotas are implementation budgets, not claims of a provider cap.
