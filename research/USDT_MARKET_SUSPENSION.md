# USDT valuation during a domestic market suspension

The repeatable checkpoint command `python -m iran_ekai usdt-review --db PATH --event-id wallex-usdt-halt-notice-2026-11-28` audits the event and existing series at an explicit cutoff. It preserves candle and indicative classifications, emits missing evidence and scenario invalidation conditions, and abstains from a price band or forecast when synchronized quotes and a reopening clock are unavailable.

Research cutoff 2026-11-29. Scope is valuation methodology and market evidence. A band built from open markets provides an indicative reference for a halted domestic venue. Access, transfers, execution, leverage/liquidation products, local bank rails and order matching are separate states.

## Event evidence

| Evidence | Date or vintage | Finding and limits |
|---|---|---|
| U1, U2 primary venue communications | Late November 2026 | Nobitex and Wallex explicitly announced pauses or restrictions, citing volatility and risk. Their notices did not specify a reopening time. Presence of these posts cannot establish the status of every venue or any reopening. |
| U3 local reporting and U4 independent reporting | 2026-11-28/29 | Reports describe additional venues pausing, with separate reports of central-bank actions. Keep each venue, pair, effective/published time, product and scope separate. A full regulator order and contemporaneous venue-level order book were not obtained for the November episode. Record the reason field as reported by each publisher. |
| U5, U6 primary notices and U7 analysis | 9 to 10 Esfand 1404, 2026-02-28 to 2026-03-01 | Tabdeal and Wallex published a planned shutdown from 21:00 to 09:00 Tehran time, citing a CBI instruction. Later TRM analysis describes broader disruptions and thin reopening liquidity. The announced window is evidence of the stated plan, with actual reopening requiring a timestamped trade or venue status. |
| U8 historical publisher post | 27 to 28 Khordad 1404, 2025-06-17 to 2025-06-18 | Nobitex described another temporary 21:00 to 09:00 window. Outage, security events and different product status can confound comparison. |
| U9 data access and counterparty context | June and November 2026 actions | US Treasury records list designations involving several named domestic exchanges. Use announcement analysis and permitted public evidence only, and review eligibility, jurisdiction, terms and rights before any connector integration. Platform data access and transacting with a venue are distinct questions. |

No synchronized historical bids, asks, depth and linked event windows were obtained under confirmed reuse terms. The events support a methodology and future data collection, with no numerical performance or forecast conclusion. Research does not establish which venues are open now.

## Deterministic relations

Rate convention is **quote units per one base**. Convert Iranian values before comparison. IRR is rial, TOMAN is ten IRR in this Phase 0 contract.

| Route | Calculation | Required inputs and interpretation |
|---|---|---|
| Direct FX | (USD per USDT) × (TOMAN per USD) | Real USDT/USD pair, same-time independent open-market local dollar bid/ask, explicitly different from CBI allocation, official benchmark or other exchange regimes |
| AED reference | (USD per USDT) × (AED per USD) × (TOMAN per AED) | Document exact CBUAE publication time or use permitted AED/USD spot observations and same-time local AED quotes. CBUAE VAT rate of 3.6725 AED/USD is dated reference data, exposed in U10, rather than a verified bid/ask at an Iranian venue. |
| Gold comparison | local fine-gold price per gram × 31.1034768 / USD price per troy ounce | Diagnostic local-FX equivalent after purity, timing, tax, fabrication and basis alignment. For jewelry normalize percent fineness and remove fees. Coin premiums, merchant spreads, settlement and transport are residuals. Review benchmark license U12. |
| Other regional routes | Convert comparable direct base/quote legs. Reverse with bid' = 1 / ask and ask' = 1 / bid | Validate market regime, quote side, settlement terms and time overlap before comparing AED, TRY, IQD or other regional sources. Compare provenance to avoid counting one upstream twice. |

The direct and AED outputs multiply bid-side legs and ask-side legs separately, yielding a quote-derived band. Valid observed bids or asks are venue-specific and are not fill guarantees. The proxy does not model fees, settlement risk, depth, volume, or local access. Do not collapse related routes into independent signals. Include the full timestamp, source and market list, denomination, quote class and status for every accepted leg. If supply of trustworthy data is insufficient, abstain. Never bridge by hardcoding USDT at USD 1.

## Measurement protocol

1. Define a window before the pause, the pause window and windows after confirmed reopening. Archive official and free-market USD/IRR separately. Preserve publisher venue timestamps, timezone, version and receipt times. Use direct public exchange data only when terms allow, and compare international pricing across independently sourced USDT/USD feeds where accessible.
2. Collect matching open-market USD and AED bid/ask, synchronized regional rates, currency quotes for the correct market regimes, gold, trading status, spreads, depth for predeclared sizes and cash or banking conditions. If one clock or side is absent, record a missing or reference condition instead of deleting the observation.
3. Separate exchange matching from restricted deposits, bank payments, transfer availability and forced liquidation. Flag market status UNKNOWN when an outage and policy halt cannot be distinguished. Track changes in market schedules, supply and demand, intervention news, geopolitical announcements, public liquidity proxies and confirmation level.
4. Compare routes by midpoint divergence and band width and publish quote age, skew, source duplication and category. Preserve each proxy separately when spreads widen. Compare proxies to the first eligible reopened trades by target horizon using a preregistered turnover and depth floor and report all events, including missing follow-up.
5. Compare to last eligible domestic price and direct USD proxy baselines. Study matched episodes by market regime and evaluate political announcements or CBI intervention with event windows and placebo dates. Liquidity changes and domestic FX reactions are hypotheses unless corroborated. Simultaneous conflict, infrastructure and controls prevent causal attribution from simple association.

| Class | Example |
|---|---|
| Deterministic math | Multiply USD per USDT by local currency per USD |
| Indicative valuation | Band assembled from time-aligned quotes conditional on the observed markets |
| Observed price | Timestamped trade on a named venue, with denomination and market status |
| Statistical forecast | Pre-registered target and horizon with vintage-safe evaluation and calibrated uncertainty |
| Economic hypothesis | If settlement constraints tighten with comparable news exposure, local USDT basis may widen after reopening |
| Unsupported | A guaranteed reopening price, unsupported central-bank claims, or invented probability |

The reusable reference is `src/iran_ekai/valuation.py`. It accepts caller-verified quotes, rejects future/stale/skewed, crossed, unsupported or disallowed legs, allows an explicit audited USD/AED reference as an input, preserves provenance and calculates route divergence. Quote classification in the module is a small typed analytical input. Consumers supply both known observation and availability times, and bid/ask backed by distinct side evidence. Quote age/skew thresholds come from the caller. `tests/test_valuation.py` contains synthetic math cases only. A single properly attributed dated public CBUAE reference is mentioned above. It is useful for the method but cannot produce a historical USDT estimate without the other legs.

## Source notes

Collected from original publishers on 2026-11-29. Public posts and article content carry publisher/platform rights. Only citations and synthesized factual descriptions are redistributed. Publisher times may display differently across renderers.

| ID | Collected from, original URL and scope |
|---|---|
| U1 | Nobitex, platform notice post 3545, November episode. https://t.me/nobitexmarket/3545 https://t.me/s/NobitexMarket |
| U2 | Wallex, platform notice post 4964, November episode. https://t.me/s/wallexchange/4964 |
| U3 | TGJU, wider venue reports. https://www.tgju.org/news/4012276/ |
| U4 | Iran International, separate reporting on venue pause and central-bank actions. https://cdn.iranintl.com/fa/202611280782 |
| U5 | Tabdeal, February 2026 venue announcement archive. https://t.me/s/tabdealplatform?before=10338 |
| U6 | Wallex, February 2026 venue announcement archive. https://t.me/s/WallexChange?before=4450 |
| U7 | TRM Labs, March 2, 2026 report and attribution for later reopening impacts. https://www.trmlabs.com/resources/blog/how-irans-crypto-market-is-reacting-to-conflict |
| U8 | Nobitex, June 2025 venue announcement archive. https://t.me/s/nobitexmarket?before=2875 |
| U9 | U.S. Treasury/OFAC, Iran actions 2026-06-02 and 2026-11-04 and FAQ updates. https://ofac.treasury.gov/recent-actions/20260602 https://ofac.treasury.gov/recent-actions/20261104 https://ofac.treasury.gov/faqs/added/2026-06-02 |
| U10 | Central Bank of the UAE, dated public VAT reference, 2026-11-27. https://centralbank.ae/umbraco/Surface/Exchange/GetExchangeRateAllCurrencyDate?dateTime=2026-11-27 |
| U11 | Coinbase Exchange, ticker API shape and public USDT/USD sample endpoint. https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-ticker https://api.exchange.coinbase.com/products/USDT-USD/ticker |
| U12 | LBMA, IBA gold benchmark and licensing. https://www.lbma.org.uk/prices-and-data/lbma-gold-price |
