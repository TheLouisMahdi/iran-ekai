# Phase 0.1 verification

Measured 2026-11-29 with Python 3.12.14 on Linux. Windows PowerShell and hosted GitHub Actions execution are pending. Dependencies built and installed from the project. `pip check` found no broken requirements.

| Check | Measured result |
|---|---|
| Baseline preservation | Four Phase 0 test files are byte-identical to the authorized archive. The complete suite includes their 36 tests. |
| Tests and schema | **71 tests passed.** Validated the original 14 canonical kinds, the new consumer price schema, 34 source entries, 38 requirements and the existing 7 WDI evidence records. |
| D-019 | Policy rejects international sources in domestic scopes, requires explicit republication, separates noncomparable series and counts overlapping upstream evidence once. |
| SCI direct source | Initial portal and PDF probes returned 503. A later set timed out. The direct CLI returned HTTP 503 and exit 2 without creating a database or choosing another source. |
| SCI local documents | Successfully parsed synthetic PDF and Excel fixtures with checked mappings, mutually distinct base years, Solar Hijri periods and exact publication metadata. No real original was available for validation. |
| Iranian secondary statistics | The full publisher article was retrieved, six SCI-attributed observations were normalized and persisted with one citation. Secondary Tehran publication display, Gregorian date, UTC publication/revision and retrieval times were recorded. Original SCI base and date were left unknown. |
| Iranian market estimates | 11 NerkhAra instrument runs parsed and persisted. All were fresh at capture under the configured age interval. Derived AED/EUR and vendor-average USD are not venue executions. |
| USDT market runs | Three unauthenticated venue adapters parsed actual order-book and completed-trade data. Each returned a recent positive-volume trade in the captured window. Wallex and Tabdeal book freshness stayed unknown. No official current status was assumed. |
| Comparative WDI | The retained CLI fetched and stored the 2020 to 2025 series. No domestic module used WDI as a fallback. |
| Storage and provenance | Sixteen live verification runs passed SQLite integrity and payload SHA checks. Domestic contexts matched emitted data and original response hashes matched citations. The 39 domestic canonical rows include citations. |
| Package | Checked ZIP CRC, relative member paths, minimum deliverables, common credential patterns, local Markdown links and tests after clean extraction. |

## Evidence

- [Actual run output](live_runs.json) includes source routes, native units, times, bounded recorded facts and storage checks. Third-party article and full market response bodies are omitted from this handover. The CLI retains local source bytes and hashes privately under applicable rights. All remote checks were read-only.
- [Original SCI CLI failure](sci_direct_cli.json), [HTTP load probes](access_probes.json) and [pinned GitHub source inspection](repository_review.json) retain failures and limited-use probes separately from verified end-to-end collection.
- [Unit/regression output](test_run.txt) and [dependency details](dependencies.json) record the installed versions and tests. Earlier Phase 0 evidence remains in the parent directory.

Observed API data stops at the capture clock. Future reachability, sustained rights and latency, primary SCI input, live production and forecast acceptance require independent evidence.
