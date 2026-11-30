# Feature registry

| Feature | Observation and availability | Use |
| --- | --- | --- |
| USD/toman, USDT/toman, 18K gold/toman per gram | NerkhAra UTC daily indicative mean, last completed day, latest retrieval vintage | Three independent targets |
| Momentum and volatility | 28 contiguous log returns, last change, seven-day average, 28-day mean and population standard deviation | Online features and regime threshold fitted on early training inputs |
| Cross-market lagged changes | Previous one- and seven-day changes of two peer markets on exact matching dates | Matched-cohort offline ablation |
| Intraday USDT volume and candles | Wallex native USDTTMN, requested time grid, positive volume and completed bars | Offline research, explicit quarantine for mismatched timestamps |
| AED/toman | Derived FX reference with shared upstream | Descriptive evidence, no claim of independent confirmation |
| International USDT/USD | Coinbase Exchange ticker, bid and ask, timestamp aligned to indicative domestic USD | Conditional valuation, excludes stale or crossed legs |
| CPI, purchasing power, Brent, market events | SCI original and separately identified republication, EIA/FRED, reviewed announcement and receipt times | Official observations, conditional deflation and research tools |
| Release surprise | Requires a prior independently timestamped expectation and comparable actual | Unknown for current catalog |
| Monetary base, fiscal balance, rates, FX access, exports, imports, liquidity growth, expectations and premiums | Additional domestic series with matching units, availability and vintage history needed | Excluded from numerical model |
| Order book, fees and restrictions | Existing observed market and valuation modules validate quote types and trading status | Execution and causal interpretations are outside the daily indicative target |

Repeated reports are grouped by event ID. A scheduled policy date alone cannot establish effective time. Receipt-time evidence gates event use. Directional association and cross-market ablation measure predictive utility only.

The joint-source probe on November 30 calculated an indicative USDT valuation from a domestic USD quote and an international USDT/USD ticker separated by 130 seconds. Both source hashes and the full calculation are in [the reference valuation receipt](evidence/prediction-live-probe.json). Venue trading permission and transaction costs were unknown.
