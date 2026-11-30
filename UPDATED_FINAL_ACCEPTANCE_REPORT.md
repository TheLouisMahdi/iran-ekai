# Independent production acceptance · 30 November 2026

**Release verified in a limited production scope. Full acceptance is pending.** Runtime source `fec79b62456d533aa47504f89ba69766f96b77fd` is serving at 100% on Cloudflare as `ad68425a-f3be-4c80-a200-d6a1ee15a0d1`. Cloudflare reported 14 ms Worker startup. All three SQLite Durable Object namespaces, both cron expressions, both enabled AI flags and the owner Access configuration were retained.

Local verification passed 121 Python tests, four recovery tests and 57 Worker tests. The runtime source passed CI on Ubuntu and Windows with Python 3.11 and 3.12. Authenticated release checks in this rollout covered 15 existing issues, 15 separately timestamped trial distributions, 48 viewport/language/page combinations, missing data, a sourced scenario assumption and exhausted quota. The new 100-question hosted Persian cohort had zero completed cases at the last authenticated read. The authenticated Edge checks were made on the preceding audit builds d4777ed7 and a046b990. The final fec79b6 build added numeric/source validation and bilingual CBI context, passed all four CI jobs and was confirmed through Cloudflare’s production control plane. A fresh authenticated UI smoke on that last build was interrupted by the busy desktop browser helper.

Seven days of operations, a physically witnessed laptop-off drill, project-attributable period charges, a new held-out prospective forecast cohort, a hosted restore drill, comprehensive domestic data and deeper autonomous research remain open. [Independent audit](INDEPENDENT_AUDIT.md) · [Live acceptance evidence](evidence/audit-live-acceptance.json) · [Release metadata](evidence/audit-production-deployment.json) · [Requirement-by-requirement status](UPDATED_REQUIREMENTS_MATRIX.csv)

## Previous forecast release


The owner-authenticated Worker issued 15 experimental forecasts before their target periods and retained them across two releases. Each received an immutable ID. The first target is the December 1 UTC daily mean. Earliest scoring requires a subsequently received source vintage after that UTC day closes. No mature prospective outcome existed at release verification.

| Check | Result |
| --- | --- |
| Reproduce baseline | 37 Worker tests, 121 Python tests and 4 recovery tests passed |
| Release tests | 45 Worker tests passed, including cutoff isolation, missing-day abstention, retry idempotency, scoring, valuation, scenarios and review |
| Live owner application | Three targets issued, five horizons each; Persian chart and English scenario comparison verified |
| Point-in-time lookup | Earlier cutoff on the issue day returned no issue; subsequent cutoff returned the stored ID |
| 24-month scenario | Nominal 100, constant 25% and 0% annual inflation returned real purchasing power of 64 and 100 |
| Data sufficiency | Unsupported 5-minute USDT and official CPI nowcast returned explicit unavailability |
| Access and architecture | Existing owner gate retained, 3 DO namespaces and 2 cron expressions verified |
| Production version | `d10764b5-12da-4272-935b-bc7627cbcb23` |

The signed-off scope is operational issue and evaluation infrastructure. Scientific acceptance remains partial. Nominal intervals undercovered on the held-out domestic series. Intraday exchange research lacks verified contiguous high-frequency feeds for several horizons. Official real-time CPI nowcasts lack an adequate release-vintage cohort. Event surprise, causal effect sizes, live regime adaptation benefits and claims of superior out-of-sample trading performance lack sufficient evidence. The backtest is labeled retrospective, and the additional research-model comparison reuses an already-inspected holdout.

[Current private ledger](https://iran-ekai-archive-pilot.poimu80.workers.dev/api/predictions) · [Issue export](LIVE_FORECAST_LEDGER.csv) · [Detailed requirement status](UPDATED_REQUIREMENTS_MATRIX.csv) · [Model results](BACKTEST_REPORT.md)
