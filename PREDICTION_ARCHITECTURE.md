# Prediction architecture

The private Worker serves forecasts independently of Workers AI. The target is the NerkhAra indicative UTC daily mean. A 1-day issue made on November 30 targets the full December 1 mean. The last completed input is November 29. Intraday spot quotes and Tehran evening samples belong to separate series.

The existing Python SQLite pipeline retains observation vintages, event receipt times, daily forecast evaluation, market microstructure checks and replay. The existing Worker preserves the official CPI collector, Iranian market collection, personal profiles, AI tools and the Tehran evening baseline. Daily forecast issuance runs inside the existing IntelligenceArchive Durable Object. No laptop process participates in production inference.

| Operation | Implementation |
| --- | --- |
| Capture and time alignment | Fixed Iranian history endpoint, identity, unit, coverage, UTC dates, positive prices, publisher and receipt clocks, SHA-256. Partial days are removed and a missing day invalidates the 28-return window. |
| Fit and compare | Offline chronological splits. Portable JSON freezes coefficients, regime boundaries, weights, empirical residual quantiles, source receipts and holdout metrics per target and horizon. |
| Issue | Existing minute trigger at UTC 00, 06, 12 and 18 hours, staggered at minutes 10–12. One successful issue batch per target per UTC day. Manual owner refresh shares idempotency and retry limits. |
| Record | Immutable issue keys, transient pending indexes, separate score keys, cutoff-filtered reads. A new release can read old issues. Future or partial target days cannot be scored. |
| Learn | Monthly review of surviving nonoverlapping matured outcomes. Candidate losses and deterioration are recorded for review. Release of a new model requires the owner-controlled release path. |
| Interpret | The AI tool reads an issued ID and point, cutoff, units and empirical coverage. Market-event annotations can link new verified catalog receipts to prior issues without inventing coefficients. |
| Scenarios | Compare assumed annual inflation over three, six, twelve or twenty-four months. Profile data remains separate. A public-source USDT valuation tool checks freshness and clock alignment before multiplying its legs. |

The owner API exposes recent issues at `GET /api/predictions`. An exact-date lookup is available at `GET /api/prediction?target=usd&horizon=7d&cutoff=2026-11-30T12:00:00Z`. The cutoff must be at or before the actual request, and encompasses both issuance and outcome visibility. The macro scenario endpoint accepts hypothetical principal, term and annual rates. The interactive form calculates locally. The complete live records include origin, model, features, numerical candidates, retrospective performance, intervals and invalidation conditions.

## Reproduce

Run from the repository root using Node 24. The research-only Python environment uses the project sources and the pinned analysis packages below. The release archive includes fitted parameters, normalized evidence and tests. Keep raw vendor captures in private storage under the existing data rights policy.

```powershell
node scripts/capture_prediction.mjs build/new-prediction-input
node scripts/benchmark_prediction.mjs build/new-prediction-input build/candidate-models.json
Push-Location deploy/cloudflare
npm.cmd ci --ignore-scripts
npm.cmd test
Pop-Location
```

Use the original captured directory and its original receipt timestamps to reproduce the released fit. Capture writes into a new directory and refuses to replace input files. A later download creates a new vintage. Benchmark output includes scores for unsuccessful candidates. Preserve old evidence before running subsequent experiments.

```powershell
python -m pip install numpy==2.4.6 statsmodels==0.15.0 scikit-learn==1.9.1
$env:PYTHONPATH=(Resolve-Path src).Path
python -B scripts/research_prediction.py --inputs build/prediction-input
node scripts/verify_intraday.mjs
```

The intraday audit also requires the four frozen Wallex responses named in its receipt files. GitHub's candidate workflow is read-only. Its monthly schedule requires a free runner allowance confirmed through the repository variable `PREDICTION_FREE_RUNNER_ENABLED`. The live prediction service runs independently of that optional job.
