# Forecast release acceptance · 2026-11-30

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
