# Phase 0.2 verification

Measured 2026-11-29 with Python 3.12 on Linux. Baseline is the owner-supplied Phase 0.1 archive, verified SHA-256 `b62c806eeadbc7a325b3c9e51e1a55e4cd7d35e4694802a9e8d5e04ea8e27645`. Phase 0 and Phase 0.1 evidence and tests were retained. Hosted production and PowerShell were not exercised.

| Check | Measured result |
|---|---|
| T-HISTORY | 15 accepted public capture requests across nine series, 28,819 observation rows. SQLite integrity OK, no FK violations and all stored upstream hashes matched. Reparsed all captured historical responses with final adapters and reproduced every count. |
| T-MEMORY | Tests confirm duplicate equal rows preserve capture time. Decimal representations deduplicate and corrections or reversions keep earlier values. As-of queries exclude future knowledge and unfinished periods. |
| T-EVENTS | Imported 12 reviewed records and confirmed zero new rows on reimport. Six phase-verified USDT-related events in the filtered timeline. Contradiction revisions are tested independently. |
| T-ANALYSIS | Measured retrospective Wallex event window 30 before and seven event/post returns. Strict replay returned insufficient sample with zero usable pre-event returns. Lead-lag had 331 paired observations at zero offset. Other commands produced four dated USD moves and a historical analogue ranking. |
| T-CPI-BRIDGE | Live Mehr secondary collection succeeded, yielding six CPI records. Bridge retained monthly metadata and abstains from WDI substitution. Three direct SCI checks failed 503 with upstream connection text. |
| T-SCHED | Live tick persisted seven Wallex rows, immediate follow-up attempted zero. Tests exercised failure recovery, cursor, leases and shared daily quota. |
| T-PACK | Ran all 100 tests, including the unchanged 71 Phase 0.1 tests. Verified the archive extraction, data and evidence hashes, required files, source syntax, imports and credential patterns. |

## Evidence files

- [Live history](history_live.json), [raw replay checks](reparse.json) and [origin probes](access_probes.json) distinguish full integration from endpoint-only checks.
- [Wallex five-year endpoint cap](wallex_range_probes.json) and [initial off-grid rejection evidence](wallex_initial_rejections.json) document investigation history.
- [CLI results](cli_checks.json) carry historical import, event analysis, actual CPI bridge and scheduler observations. No real financial transaction or production schedule ran.
- [Brent bundled archive checksum](brent_archive.json) is bound to the producer series, date and attribution. [Test log](test_run.txt) contains the measured regression suite.

Historical NerkhAra and Wallex bytes stayed in the verification SQLite database. Public package retains metadata and hashes. The EIA series and curated events are bundled. Current receipt-time datasets establish descriptive history and avoid falsely assuming prior availability.
