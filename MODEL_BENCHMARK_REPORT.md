# Model benchmark

| Target | Rows | Public source | Publisher UTC |
| --- | --- | --- | --- |
| usd | 3717 | [NerkhAra](https://nerkhara.com/api/v1/history/usd.json) | 2026-11-30T09:47:16.000Z |
| usdt | 3154 | [NerkhAra](https://nerkhara.com/api/v1/history/usdt.json) | 2026-11-30T09:47:16.000Z |
| gold-18k | 3716 | [NerkhAra](https://nerkhara.com/api/v1/history/gold-18k.json) | 2026-11-30T09:47:16.000Z |

The portable benchmark evaluated 10,090 held-out target–horizon observations across 15 cells. Observations overlap across horizons. The research benchmark repeated evaluation on common rows for cross-market ablation with scikit-learn 1.9.1 and statsmodels 0.15.0. Its holdout had already been inspected in the initial benchmark. It provides exploratory comparisons. MAE uses toman per asset unit.

| Target | Days | Held out | Validation choice | Holdout chosen MAE | Naive MAE | Own ridge | Cross-market ridge | Boosting MAE |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| usd | 1 | 712 | ETS | 1910.90 | 1910.90 | 1946.26 | 1985.89 | 2026.54 |
| usd | 7 | 703 | ridge_cross | 4730.59 | 4805.59 | 4652.84 | 4730.59 | 4776.89 |
| usd | 30 | 680 | ridge_cross | 10847.50 | 12603.68 | 10969.56 | 10847.50 | 11749.93 |
| usdt | 1 | 616 | gradient_boosting | 2275.17 | 2253.18 | 2223.86 | 2318.30 | 2275.17 |
| usdt | 7 | 610 | ridge_cross | 5491.70 | 5714.38 | 5427.13 | 5491.70 | 5587.53 |
| usdt | 30 | 587 | ridge_cross | 11576.86 | 13272.04 | 11633.36 | 11576.86 | 12248.18 |
| gold-18k | 1 | 712 | AR1 | 243213.32 | 245275.05 | 245185.45 | 250966.69 | 251463.25 |
| gold-18k | 7 | 702 | ridge_own | 573230.59 | 585466.41 | 573230.59 | 577676.98 | 571863.78 |
| gold-18k | 30 | 679 | ridge_own | 1432352.26 | 1590279.78 | 1432352.26 | 1438434.68 | 1404097.41 |

AR(1) and ETS fit the longest contiguous training run. The seasonal benchmark aligns to the target weekday. Boosting and ridge use frozen training data. Peer return features alter cohort coverage. Compare paired losses within a row. Selection and audit outcomes for all challengers remain in [research evidence](evidence/prediction-challengers.json). A post-hoc winning model needs a fresh prospective cohort before promotion.
