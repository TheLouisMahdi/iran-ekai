# Chronological backtest

The daily latest-vintage experiment uses the earliest 50% of observation dates for training, the next 15% for model selection, the next 15% for residual calibration and the final 20% for evaluation. A training, selection or calibration label must mature before its partition boundary. Every rolling origin requires 29 contiguous levels and an exact target date. Point-in-time access to the historical vendor revisions is unavailable. These are retrospective results.

| Target | Days | Train / select / calibrate / test | Holdout begins | Ensemble MAE | Persistence MAE | RMSE | MASE | Directional accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| usd | 1 | 1828/556/555/712 | 2024-11-11 | 1910.90 | 1910.90 | 3217.65 | 12.53 | 0.02 |
| usd | 3 | 1826/554/553/708 | 2024-11-11 | 3006.19 | 3036.99 | 4944.67 | 19.69 | 0.59 |
| usd | 7 | 1822/550/549/703 | 2024-11-11 | 4676.10 | 4805.59 | 7308.07 | 30.61 | 0.64 |
| usd | 14 | 1815/543/542/696 | 2024-11-11 | 7283.95 | 7618.37 | 10419.06 | 47.65 | 0.67 |
| usd | 30 | 1799/527/526/680 | 2024-11-11 | 11570.07 | 12603.68 | 15167.38 | 75.52 | 0.74 |
| usdt | 1 | 1547/471/471/629 | 2025-03-09 | 2202.92 | 2252.14 | 3269.17 | 11.73 | 0.52 |
| usdt | 3 | 1545/469/469/627 | 2025-03-09 | 3555.52 | 3555.52 | 5230.51 | 18.93 | 0.00 |
| usdt | 7 | 1541/465/465/623 | 2025-03-09 | 5499.64 | 5662.08 | 8002.46 | 29.24 | 0.58 |
| usdt | 14 | 1534/458/458/616 | 2025-03-09 | 8038.58 | 8386.26 | 11245.54 | 42.73 | 0.60 |
| usdt | 30 | 1518/442/442/600 | 2025-03-09 | 11947.50 | 13040.96 | 15855.73 | 63.30 | 0.69 |
| gold-18k | 1 | 1828/555/555/712 | 2024-11-10 | 245275.05 | 245275.05 | 430278.56 | 51.52 | 0.02 |
| gold-18k | 3 | 1826/553/553/708 | 2024-11-10 | 381383.74 | 385901.59 | 638279.14 | 80.07 | 0.41 |
| gold-18k | 7 | 1822/549/549/702 | 2024-11-10 | 574340.42 | 585466.41 | 884529.04 | 120.50 | 0.65 |
| gold-18k | 14 | 1815/542/542/695 | 2024-11-10 | 890056.14 | 922795.44 | 1222736.34 | 186.82 | 0.69 |
| gold-18k | 30 | 1799/526/526/679 | 2024-11-10 | 1511341.78 | 1590279.78 | 2004788.09 | 316.80 | 0.71 |

Direction uses three signs including unchanged. The directional score for persistence can be low even when its absolute error is competitive. [Per-regime results and approximate block uncertainty](evidence/prediction-benchmark.json) include all candidates. Block standard-error intervals use successive blocks of scored rows and are approximate under autocorrelation. Multiple comparisons preclude a general superiority claim.

## Intraday USDT

Wallex returned no 1-minute data during the requested seven-day window. Its 15-minute and four-hour responses contained off-grid rows and were quarantined. The 60-minute response yielded 377 eligible completed positive-volume bars. On 95 hourly holdout origins, persistence MAE was 538.05 toman versus 891.09 for linear drift. On 68 four-hour holdout origins, persistence scored 1,011.72 versus 1,022.98 for the validation-selected reversal. Execution rights, ongoing exchange availability, costs and calibration remain separate from historical candle prediction. [Capture and cohort audit](evidence/prediction-intraday-audit.json)
