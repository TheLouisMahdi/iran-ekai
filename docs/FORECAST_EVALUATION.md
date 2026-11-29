# Forecast evaluation

## Measured results

On 2026-11-29, the project imported the verified archive for EIA Europe Brent Spot Price FOB and evaluated one UTC observation day at each origin from January 1 through December 31, 2025. Fixing the window and cohort let both baselines score the same eligible days. The series is a global oil reference expressed in nominal USD per barrel. [Full cohort and results](../evidence/forecast_brent_2025.json)

| Run | Joint sample | Persistence MAE / RMSE | Weekly naive MAE / RMSE | Exclusions |
|---|---:|---:|---:|---|
| Captured-vintage replay | 0 | Unavailable | Unavailable | 112 missing outcomes and 253 without eligible historical inputs |
| Latest-snapshot descriptive | 246 | 1.023 / 1.350 | 2.399 / 3.307 | 112 missing outcomes and 7 without complete paired inputs |

The strict run found no evidence that the archived inputs were available at their 2025 forecast origins. The snapshot comparison shows lower errors for persistence in this selected extract. Model promotion, historical operational performance and uncertainty calibration remain unverified. All target days and exclusions appear in the evidence file.

A prospective smoke check also issued two research forecasts for November 30, 2026 UTC using the runtime clock. A fresh database connection found both forecast rows. Both score attempts returned `target_in_progress` and wrote zero evaluations. The test used a temporary database and retained evidence JSON. An operational series needs a persistent ledger and a later source capture to score real outcomes. [Prospective smoke result](../evidence/forecast_prospective_smoke.json)

## Protocol and persistence

- The vintage replay uses observations whose stored `known_at` and daily interval end are no later than one microsecond before target start. Each target uses the first captured numeric outcome known at the report cutoff. Explicit nulls, absent dates and unsupported daily boundaries stay unscored as applicable.
- The retrospective mode uses the latest snapshot for both inputs and outcomes while ordering train and target by observation interval. It deliberately relaxes the historical receipt constraint. Its output always carries the `latest_snapshot_descriptive` mode.
- The persistence baseline uses the latest eligible full UTC day from the preceding 14 dates. The weekly naive baseline needs the eligible value for exactly seven calendar days before the target. The common-cohort rule records unavailable inputs or outcomes separately.
- The issue command timestamps and commits its point estimate before the target day starts. For retries with the same explicit input cutoff, it returns the existing ledger entry while issuance is open. Forecasts include the model version, input revision, receipt, URL and payload SHA-256. The score operation writes the first numeric outcome and signed and absolute errors once. Local SQLite triggers block ordinary update and delete operations on these ledgers. File-level administration remains a privileged trust boundary.
- The benchmark contains point errors. Nominal coverage, interval width, calibration, regime robustness and markets other than this commodity series require separate experiments. The module omits unsupported prediction intervals and probabilities.
- `forecast score-ready` records up to 30 newly available scores per invocation by default, with a maximum of 100. It scores closed UTC days against the earliest captured numeric revision of the complete target interval. Missing or misaligned outcomes stay open. Each batch is atomic and retries do not rewrite recorded evaluations. An authorized collector or timer can invoke it after importing outcomes.

## Reproduction

From the repository root with the package installed, import the archive into a separate database and invoke both modes.

```powershell
python -m iran_ekai memory import-eia --db forecast-demo.sqlite --file data/phase02/eia-brent-via-fred.csv --proof evidence/phase02/brent_archive.json
python -m iran_ekai forecast backtest --db forecast-demo.sqlite --series eia.brent.daily --from 2025-01-01 --to 2025-12-31 --as-of 2026-11-29T09:59:47.547944Z
python -m iran_ekai forecast backtest --db forecast-demo.sqlite --series eia.brent.daily --from 2025-01-01 --to 2025-12-31 --as-of 2026-11-29T09:59:47.547944Z --retrospective
python -m iran_ekai forecast score-ready --db forecast-demo.sqlite --limit 30
python -m unittest discover -s tests -p test_forecast.py -v
```

The focused suite passed eight tests on Python 3.11. It exercises immutable issuance, retries, pre-cutoff and withdrawn data, first numeric scoring, batch rollback and both evaluation modes. The command ran successfully against an empty ledger and scored zero records. Prospective performance requires repeat collection, issuance and observed outcomes from authorized sources.

## Attribution

- Model and evaluation methods collected from Rob J. Hyndman and George Athanasopoulos, *Forecasting: Principles and Practice*, third edition, §§ 5.2, 5.8–5.9. Consulted 2026-11-29. Methodology reference. The implementation is original project code. [Publisher reference](https://otexts.com/fpp3/toolbox.html)
- Dataset collected from the U.S. Energy Information Administration via the Federal Reserve Bank of St. Louis, FRED series DCOILBRENTEU. Capture version 2026-11-29T09:59:47.547944Z. U.S. federal source, acknowledgment requested. The archive digest is recorded in the original capture proof and verified on import. [Data series](https://fred.stlouisfed.org/series/DCOILBRENTEU) · [EIA reuse terms](https://www.eia.gov/about/copyrights_reuse.php)
