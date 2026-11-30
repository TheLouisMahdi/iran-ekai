# Forecast performance

The independent audit measured the daily issue path on identical source bytes, end-to-end browser navigation and directly reported provider CPU. The local job improved, while the same live USD lookup was slower in the small observational sample. [Before and after](INDEPENDENT_AUDIT.md) · [Replay timings](evidence/audit-workstation-performance.json) · [Provider analytics](evidence/audit-worker-usage.json)

## Previous forecast release

On November 30, 2026, one authenticated Edge session repeatedly navigated to the private production ledger containing 15 issues. Measurements include browser automation, navigation and waiting for the rendered JSON node. The warm Durable Object caches owner-gated reads for 30 seconds and invalidates on updates. HTTP responses remain private and no-store.

| Path | N | P50 | P95 | P99 |
| --- | ---: | ---: | ---: | ---: |
| Full ledger before object cache (ms) | 25 | 574 | 934 | 1073 |
| Full ledger after object cache (ms) | 25 | 393 | 539 | 542 |
| Local numerical inference only (ms) | 10090 | 0.0028 | 0.0056 | 0.0110 |

The post-change median meets 500 ms in this sample. The tail exceeds it. This deployment comparison is observational and includes network variability. A 25-observation P99 is the sample maximum. Wrangler reported 16 ms Worker startup for the final release. Full cold network latency and production CPU per request were not isolated.

The portable benchmark processed 10090 holdout predictions in a complete run of 259.63 ms including fitting, calibration and metrics. Three production submissions succeeded and fifteen records were read back. No fresh end-to-end hosted LLM latency percentile or reliable multi-market processing SLA was established in this release. [Raw samples](evidence/prediction-latency.json).

A separate workstation probe fetched three fresh upstream files concurrently and calculated fifteen uncommitted forecasts in 2.223 seconds. Individual download-plus-inference times were 2.058–2.175 seconds. These are single-run observations. [Live source measurements](evidence/prediction-live-probe.json).
