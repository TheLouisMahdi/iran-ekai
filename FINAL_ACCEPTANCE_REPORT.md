# Checkpoint acceptance report

The November 30 prediction release has separate measured acceptance results. [Forecast release acceptance](UPDATED_FINAL_ACCEPTANCE_REPORT.md)

Date 2026-11-29. Delivery status `LATEST_VERIFIED_CHECKPOINT`. The working project is in a single private GitHub repository. The local Windows application and the local Workers feasibility pilot have separate evidence scopes. Hosted availability, zero-cost operation and seven-day runtime acceptance remain open.

## Reproduced and verified

| Area | Measured result | Evidence |
|---|---|---|
| Baseline | The authoritative archive extracted cleanly. The original 100-test baseline passed before feature work. | [Baseline audit](docs/BASELINE_AUDIT.md) |
| Web UI | Edge displayed comparative WDI, EIA Brent and 12 dated events. Chart selection changed 61 valued observations in 90 days to 17 in 30 days. Persian text used RTL and a 390-pixel view showed a single-column layout. | [Browser and integration evidence](evidence/checkpoint_checks.json) |
| Owner scenario | Authorized loopback and TLS path tests passed. Unauthenticated access, plaintext non-loopback access, missing custom request header and repeated invalid credentials were denied. The calculator persisted no input. | [Regression output](evidence/checkpoint_verification.txt) |
| Data | Six annual WDI observations, 3,716 indicative NerkhAra USD rows and 28 Wallex candle rows were collected on Windows. The direct SCI path failed at TLS. Mehr yielded six secondary CPI observations plus citation. | [Network matrix](docs/NETWORK_ACCESS.md) |
| Research | Fixed Crossref lanes ingested 12 English-query and seven Persian-query references. Search retained citation and availability. | [Research workflow](docs/RESEARCH_WORKFLOW.md) |
| Forecasts | Two one-day-ahead reference forecasts were persisted before the target. Strict historical Brent replay found no eligible 2025 vintages. The 246-target run is descriptive. | [Forecast evaluation](docs/FORECAST_EVALUATION.md) |
| USDT | A retrospective review identified candle and indicative context, missing same-time quotes and missing reopening fills. The workflow abstained from a price band. | [USDT study](research/USDT_MARKET_SUSPENSION.md) |
| Local inference | On eight Persian reasoning cases, Qwen3 0.6B passed two and Qwen2.5 1.5B passed four after loading. Neither model met the quality needed for promotion. | [Model benchmark](docs/MODEL_BENCHMARK.md) |
| Infrastructure and recovery | Worker snapshot built and passed local runtime checks. SQLite backup and restore reproduced six observations and one citation with matching payload digest. | [Cost and hosting](docs/INFRASTRUCTURE_COST.md) · [Recovery](docs/RECOVERY.md) |

The integrated checkpoint passed 119 application and regression tests, four Python recovery tests and four Worker tests. A protected HTTP smoke check returned two research matches and one recorded forecast. The application served 20 serial loopback requests to the 90-day market API with a 16.38 ms median. This route measurement covers local serial requests. The recorded PyPI advisory scan returned no listed advisories for 15 installed functional dependencies. [Test evidence](evidence/checkpoint_verification.txt) · [Advisory snapshot](evidence/dependency_advisories.json)

## 2026-11-29 checkpoint re-verification

The extracted baseline reproduced 100 tests. The updated package passed 121 application tests, four recovery tests and five Worker tests. Local Wrangler returned HTTP 403 without Access context and HTTP 200 on the known archive paths with a simulated matching identity. Edge showed active Workers Free and Zero Trust Free in the account the owner approved for the read-only pilot. The approved archive version serves all traffic behind owner-only Cloudflare Access. Anonymous checks on six paths received HTTP 302 to the gate. The owner session verified both language pages, Persian RTL, the primary link to the World Bank publication, six records and archive health. All 15 JSON fields matched the committed snapshot and the original capture matched its recorded SHA-256. Billed spend, hosted source access and production uptime remain open. [Hosted pilot evidence](evidence/hosted_archive_pilot.json) [Re-verification record](evidence/continuation_verification.md)

## Hosted CPI and market collection

Cloudflare Free retrieved 14 Iranian market estimates and the world gold spot reference on schedule. The owner session verified 15 fresh quotes, both languages and the XAU timestamp advancing without a reload. Anonymous requests to all eight endpoints reached the access gate. [Market evidence](evidence/hosted_market_refresh.json)

Cloudflare Cron captured the national CPI republication from Mehr News Agency at `18:30:55Z`. The four figures match the retained original Mehr 1405 report. The first direct hosted SCI workbook capture remains blocked by origin TLS errors. No newer national SCI release was verified. The official and republication records have independent provenance. The six-hour CPI and one-minute market triggers are active. [CPI evidence](evidence/official_cpi_refresh.json)

## Open acceptance gates

- Seven days of hosted uptime and measured zero charges. Owner-only access and server-side Cron execution were verified for the Cloudflare pilot.
- Official SCI receipt and validation, wider domestic indicator coverage, dated reopenings and permission for production redistribution.
- End-to-end LLM assistant, full research autonomy, scientific learning, calibrated prospective forecasts, comprehensive private portfolio/advisory features and remaining interface and administration areas.
- Hosted security review, service-side origin access, operation logs, resource exhaustion and at least seven observed production days.

Use the [acceptance matrix](requirements/ACCEPTANCE_MATRIX.csv), [owner actions](OWNER_ACTIONS_REQUIRED.md), [security controls](SECURITY.md), [handover](docs/SECURE_HANDOVER.md), and [continuation](NEXT_ACTIONS.md) when resuming. The private GitHub remote uses the owner-authorized repository URL. Current distribution includes the checkpoint ZIP.
