# Forecast calibration

The independent release records a separately timed rolling distribution on 15 real issues. Historical coverage improved, while discrete CRPS improved in only 11 of 30 asset/horizon/regime groups. Zero prospective outcomes had matured. [Paired results](evidence/audit-forecast-distributions.json) · [Prospective verification](evidence/audit-live-acceptance.json)

Signed log residuals from a separate chronological calibration partition determine empirical quantiles. The point is the model center. Median and expected price additionally use calibration residuals. Distribution shift and overlapping origins limit coverage. An arbitrary threshold probability is withheld in the live interface.

| Target | Days | N | 50% observed | 80% observed | 95% observed | Up-event Brier | Clipped log loss |
| --- | --- | --- | --- | --- | --- | --- | --- |
| usd | 1 | 712 | 39.04% | 68.26% | 85.53% | 0.246 | 0.685 |
| usd | 3 | 708 | 40.54% | 60.73% | 81.36% | 0.246 | 0.684 |
| usd | 7 | 703 | 35.85% | 59.03% | 74.96% | 0.230 | 0.653 |
| usd | 14 | 696 | 27.16% | 54.45% | 67.67% | 0.225 | 0.643 |
| usd | 30 | 680 | 18.09% | 36.47% | 60.74% | 0.197 | 0.584 |
| usdt | 1 | 629 | 31.48% | 64.23% | 82.83% | 0.238 | 0.669 |
| usdt | 3 | 627 | 31.10% | 60.29% | 79.43% | 0.243 | 0.679 |
| usdt | 7 | 623 | 34.35% | 59.71% | 75.76% | 0.230 | 0.653 |
| usdt | 14 | 616 | 31.17% | 60.23% | 72.40% | 0.223 | 0.639 |
| usdt | 30 | 600 | 31.50% | 56.00% | 72.17% | 0.190 | 0.566 |
| gold-18k | 1 | 712 | 38.62% | 64.04% | 83.85% | 0.247 | 0.688 |
| gold-18k | 3 | 708 | 32.91% | 55.23% | 86.16% | 0.247 | 0.691 |
| gold-18k | 7 | 702 | 37.75% | 59.69% | 81.91% | 0.233 | 0.660 |
| gold-18k | 14 | 695 | 31.22% | 53.81% | 75.68% | 0.216 | 0.624 |
| gold-18k | 30 | 679 | 21.80% | 41.53% | 63.03% | 0.229 | 0.718 |

The up event is a target daily mean strictly above the origin level. Ties count as non-up. Its research probability comes from a 101-point empirical residual grid. Log loss clips probabilities to [0.005, 0.995]. These measurements do not justify publishing calibrated probabilities of gain or of crossing an arbitrary threshold. Prospective coverage begins accumulating only after target observations arrive.

## Rolling calibration challenger

A second walk-forward study scaled log errors by trailing 28-day volatility and updated its 250-residual window only after the matching target day matured. It used at least 100 residuals per issue. On the same holdout, observed 80% coverage ranged from 72.7% to 79.8%. The original holdout had already been inspected when this experiment was designed. It is an exploratory challenger and needs a fresh prospective evaluation before promotion. Tail quantile losses and cohort sizes are in [the measured results](evidence/prediction-rolling-calibration.json). Reproduce with `node scripts/rolling_calibration.mjs`.
