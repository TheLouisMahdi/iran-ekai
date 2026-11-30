# Forecast model registry

Released artifact `daily-v1-e78570edb759`. Each of fifteen target-horizon cells has its own coefficients, selection weights, two volatility regimes and residual sample. The retained persistence benchmark uses the last available completed UTC daily mean.

| Candidate | Fitting and inference | Status |
| --- | --- | --- |
| Persistence | Last observed level | Permanent comparator |
| Historical drift | 28-return average extrapolated over the actual input-to-target distance | Compared |
| Short momentum | Seven-return average, same distance | Compared |
| One-step reversion | Half reversal of latest log change | Compared heuristic |
| Direct ridge | Fixed L2 slope penalty, intercept and three past-only features, separate fit for each horizon | Compared learned model |
| Regime ensemble | Inverse validation loss of up to two candidates in each regime, fallback to persistence for small samples or insufficient validation gain | Issued for prospective evaluation |
| ETS / recursive AR(1) / weekly naive / standardized ridge / histogram gradient boosting | Independent research benchmarks on matched cross-market cohorts | Experimental |

The champion in production for the prior evening USD series remains independently versioned. Issuing an experimental forecast does not promote it to a verified trading signal. Roll back the Worker release or redeploy the previous tested parameter artifact. Issues and scores have separate keys and survive a code rollback.

## Upstream review

| Repository | License reported by GitHub | Last push (UTC) | Archived |
| --- | --- | --- | --- |
| [Nixtla/statsforecast](https://github.com/Nixtla/statsforecast) | Apache-2.0 | 2026-11-23T21:14:45Z | no |
| [statsmodels/statsmodels](https://github.com/statsmodels/statsmodels) | BSD-3-Clause | 2026-11-30T09:31:15Z | no |
| [lightgbm-org/LightGBM](https://github.com/lightgbm-org/LightGBM) | MIT | 2026-11-30T03:25:27Z | no |
| [dmlc/xgboost](https://github.com/dmlc/xgboost) | Apache-2.0 | 2026-11-29T06:04:07Z | no |
| [catboost/catboost](https://github.com/catboost/catboost) | Apache-2.0 | 2026-11-29T18:00:47Z | no |
| [Nixtla/neuralforecast](https://github.com/Nixtla/neuralforecast) | Apache-2.0 | 2026-11-24T16:30:32Z | no |
| [google-research/timesfm](https://github.com/google-research/timesfm) | Apache-2.0 | 2026-11-13T04:53:12Z | no |
| [amazon-science/chronos-forecasting](https://github.com/amazon-science/chronos-forecasting) | Apache-2.0 | 2026-11-27T08:21:26Z | no |
| [sktime/pytorch-forecasting](https://github.com/sktime/pytorch-forecasting) | MIT | 2026-11-28T19:04:17Z | no |
| [yuqinie98/PatchTST](https://github.com/yuqinie98/PatchTST) | Apache-2.0 | 2024-08-12T13:12:51Z | no |
| [bashtage/arch](https://github.com/bashtage/arch) | NOASSERTION | 2026-11-21T20:59:05Z | no |
| [hmmlearn/hmmlearn](https://github.com/hmmlearn/hmmlearn) | BSD-3-Clause | 2024-10-31T09:14:35Z | no |
| [pymc-devs/pymc](https://github.com/pymc-devs/pymc) | NOASSERTION | 2026-11-25T16:32:47Z | no |

Statsmodels and scikit-learn ran offline. Seasonal ARIMA, Theta, state-space/Kalman, factor, VAR/VECM and Bayesian approaches need additional distinct chronological validation. GARCH and hidden-state approaches target conditional uncertainty or latent regimes. Boosted trees were represented by histogram gradient boosting. TFT, N-BEATS, N-HiTS, PatchTST, TimesFM and Chronos require separate dependency, memory and training-vintage evaluations. No production speed or accuracy measurements were inferred for unexecuted families. Hierarchical reconciliation requires an evidenced aggregation identity. Code licenses and model checkpoint licenses require separate review.
