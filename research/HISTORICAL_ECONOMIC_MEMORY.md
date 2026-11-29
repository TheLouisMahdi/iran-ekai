# Historical sources and temporal evidence

## Measured market coverage

The [live evidence](../evidence/phase02/history_live.json) contains 15 successful captures and 28,819 observation rows across nine series. Capture date was 2026-11-29. Date ranges are actual accepted rows. Missing days and source nulls are retained. The complete, attributed EIA CSV is included. Other raw market responses were retained in the measured SQLite run, with hashes and coverage exported here. Vendor publication and underlying reuse rights were recorded separately.

| Series | First to last usable period | Rows and claim boundaries |
|---|---|---|
| NerkhAra USD | 2016-09-21 to 2026-11-28 | 3,716. Indicative Tehran market averages in TOMAN/USD. Five UTC calendar labels absent. |
| NerkhAra AED | 2026-08-24 to 2026-11-28 | 97. Derived reference in TOMAN/AED. No older authorized coverage verified. |
| NerkhAra gold 18K | 2016-09-21 to 2026-11-28 | 3,715. Indicative TOMAN per gram at stated purity. |
| NerkhAra Emami | 2016-09-21 to 2026-11-28 | 3,721. Indicative TOMAN per Emami coin. |
| NerkhAra USDT | 2018-04-12 to 2026-11-28 | 3,153. Multi-venue indicative TOMAN/USDT aggregate. Venue identity and matching status cannot be recovered from daily means. |
| Wallex USDT | 2020-01-01 to 2026-11-28 | 2,503 UTC daily candles in TOMAN/USDT after schema review. 21 calendar labels missing over the entire span. |
| EIA Europe Brent via FRED | 1987-05-20 to 2026-11-24 | 10,310 date rows, 9,137 numeric. USD per barrel, external physical benchmark. Gaps include non-session dates. |
| Pink Sheet gold and Brent | 1960-01 to 2026-10 | 802 monthly rows each. November 3, 2026 edition. Gold USD per troy ounce and Brent USD per barrel. |

NerkhAra [documents](https://nerkhara.com/en/api/) attribution, retention of publisher time and permitted API use. Its [methodology](https://nerkhara.com/en/methodology/) describes inputs and derived rates. Individual historical inputs and vintages are unavailable. The captured vendor payload identifies UTC-day means and an incomplete current day, which is excluded. No market-status or execution claims are derived from these prices. Evaluate upstream rights before republishing its history.

Wallex [developer documentation](https://api-docs.wallex.ir/) and the observed public USDTTMN chart route supplied the native symbol, prices and time columns. Five-year single request returned only 400 points. The collector limits each request to at most 366 dates. Two cases in each of 2020 and 2021 had starts off the UTC-midnight grid. They were retained in the measured raw snapshots and excluded from the uniform daily series. Their exact times appear in [live evidence](../evidence/phase02/history_live.json) and the earlier symmetrical rejections in [audit evidence](../evidence/phase02/wallex_initial_rejections.json). The pattern is compatible with clock transitions, with no verified boundary semantics for those rows. Candle volume is retained as a provider number with unit unconfirmed. Trade status remains unknown.

Nobitex UDF history returned 403 on the tested official route. Tabdeal spot history candidate returned 404. The Phase 0.1 recent-trade implementations still exist. Neither probe verifies a venue candle integration. The measured [response/provenance log](../evidence/phase02/access_probes.json) preserves failure states. Permissions and territory eligibility remain an operator gate.

The EIA public-data reuse terms require attribution. Series name is Europe Brent Spot Price FOB. Producer is U.S. Energy Information Administration, distributed via FRED. The included bytes were captured on 2026-11-29 with the latest observation on 2026-11-24. The CSV's source and SHA-256 are documented in [archive provenance](../evidence/phase02/brent_archive.json). [Official EIA series](https://www.eia.gov/dnav/pet/hist/rbrted.htm) · [FRED series](https://fred.stlouisfed.org/series/DCOILBRENTEU) · [EIA reuse terms](https://www.eia.gov/about/copyrights_reuse.php)

Pink Sheet workbook headers and description were checked. The historical gold series is a published monthly London fixing reference, described as the afternoon price for 99.5%-fine gold. It is distinct from local physical gold, LBMA direct feeds and tradable quotes. Upstream publisher licences and terms limit reuse, so no workbook is bundled. The earlier January 2025 link served a different edition. The selected current document is from the World Bank catalogue. [World Bank publication](https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/world-bank-commodities-price-data-the-pink-sheet) · [Dataset terms](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets) · [LBMA licensing](https://www.lbma.org.uk/prices-and-data/lbma-gold-price)

## Events and domestic inflation

The [seed archive](../data/phase02/iran-events.json) contains 12 researched event records with their source paths and claim locators. They cover dated exchange notices, sanctions, negotiation, domestic budget reporting, a CPI republication and public statements on energy and conflict. Planned February suspension windows came from venue notices. Actual matcher stops and reopening times remain unknown. November notice dates are corroborated by dated reporting, with no exact effective times asserted. Event variable tags index relevance and are separate from economic effects. No curated event was assigned a false contradiction. Contradictory evidence and later corrections are tested.

SCI [catalog](https://amar.org.ir/statistical-information/statid/58298), [PDF](https://amar.org.ir/Portals/0/Articles/shg0507.pdf) and national series catalog 28579 again failed with HTTP 503 and the displayed upstream connection failure. Indexed links identify paths without providing verified document bytes. No authorized original PDF/XLSX became available for genuine parser validation. The inherited file parser remains usable once a rights-cleared original becomes accessible. The verified live [Mehr CPI import](../evidence/phase02/cli_checks.json) adds six secondary observations without assigning original release time or base year. The WDI comparative policy and Phase 0.1 original import protections remain in force.

## Analysis semantics

Historical rows have a civil/market period and an independent `known_at` stamp from measured capture. Subsequent changes append new revisions. No provider observation date is copied into the information cutoff. Daily returns require adjacent rows by default. Rolling sample volatility is per daily return. Lead-lag aligns calendar periods and reports the pair count, Pearson coefficient and an IID Fisher interval when applicable. Positive lag places the right series later. Testing many lags, overlapping windows, non-trading and autocorrelation limit interpretation. Calendar dates are UTC in market series, with explicit precision for civil-date-only events.

Event studies use the historical pre-event mean or an explicitly supplied comparative series. Cumulative abnormal return is a sum of simple-return residuals. It does not compound. The report returns sample counts and an approximate IID interval on the baseline when eligible. The verified retrospective Wallex study used 30 pre-event and 7 event/post dates. The same invocation in strict replay withheld the repriced baseline before capture and returned insufficient sample. Known-at policy is intentionally conservative until contemporaneous archives exist. No effect is treated as causal.

Regime changes compare against past mean rolling volatility. Scenario comparison uses earlier return and volatility windows without future outcomes. These are transparent baselines, with no estimated scenario probabilities. [MacKinlay, 1997 event-study reference](https://www.bu.edu/econ/files/2011/01/MacKinlay-1996-Event-Studies-in-Economics-and-Finance.pdf) · [FRED real-time and vintage conventions](https://fred.stlouisfed.org/docs/api/fred/realtime_period.html)

## Open-source shortlist

| Project | Inspected detail and decision |
|---|---|
| [BaseMax USD-Nima-Iran-Rate-Dataset](https://github.com/BaseMax/USD-Nima-Iran-Rate-Dataset/blob/662184948ec298bb70a802da4ff3657c0d108a31/README.md) | NIMA buy rate and TGJU downstream origin, in IRR. MIT repository license does not grant upstream data rights. Excluded from Tehran free-market history. |
| [Hazm](https://github.com/roshan-research/hazm/blob/a399c8293c5165544aaef76ead78bda9f4275888/pyproject.toml) | MIT, Persian NLP. Inspected 0.12.1 manifest limits Python to 3.12-3.13 and declares NLP dependencies. Deferred until a labeled Persian event corpus justifies automated processing. |
| [pytse-client](https://github.com/Glyphack/pytse-client) | GPL-3.0-only manifest, Tehran equity client with pandas/aiohttp and live TSETMC dependence. Candidate for a later equities scope, outside the current market ingestion. |
| [eventstudy](https://github.com/LemaireJean-Baptiste/eventstudy/blob/f2537304b6e3f8eff369bc493ab5a80fd19aac0f/setup.py) | GPL-3.0 setup and requirements. Broader financial estimators are a possible external comparison. Local small implementation preserves project receipt-time and missingness rules. |
| [Statsmodels](https://github.com/statsmodels/statsmodels/tree/d1537d9db34d866b36aeef8252af9996253f41f1) | BSD-3-Clause econometrics library. Revisit for robust dependence-aware inference on richer datasets. |
| [PersianTools](https://github.com/majiidd/persiantools) | MIT, installed 6.2.0 from the existing Phase 0.1 optional extra. Retained for Solar Hijri conversion. |

Upstream manifests and URLs were inspected on 2026-11-29. No third-party repository code was executed or vendored during this phase. No new Python dependency was required.
