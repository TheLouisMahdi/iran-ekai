# Iranian economic data source registry

D-019 requires Iranian sources for domestic economic evidence. Assign authority by the specific metric and regime. SCI originals are first for domestic CPI. Iranian republications and indicative estimates remain clearly marked. WDI and IMF serve comparative and external analysis. The canonical registry is [data_sources.json](../data/data_sources.json), with per-source coverage, access, verification, roles, timing and rights.

| Source ID | Publisher | Phase 0.1 role | Verification | Probe HTTP |
|---|---|---|---|---|
| central-bank-iran | [Central Bank of Iran](https://www.cbi.ir/ExRates/rates_fa.aspx) | domestic_primary_distinct_series | BLOCKED_FROM_RUNTIME | 200 |
| statistical-center-iran | [Statistical Center of Iran](https://amar.org.ir/) | domestic_primary | BLOCKED_FROM_RUNTIME | 503 |
| tgju | [TGJU](https://www.tgju.org/) | domestic_indicative_rights_pending | PUBLIC_PAGE_VERIFIED | 200 |
| bonbast | [Bonbast](https://www.bonbast.com/) | domestic_indicative_rights_pending | PUBLIC_PAGE_VERIFIED | 200 |
| nobitex | [Nobitex market API documentation](https://apiv2.nobitex.ir/v2/trades/USDTIRT) | domestic_direct_market | LIVE_INTEGRATION_VERIFIED | 200 |
| wallex | [Wallex market API documentation](https://api.wallex.ir/v1/trades?symbol=USDTTMN) | domestic_direct_market | LIVE_INTEGRATION_VERIFIED | 200 |
| codal | [CODAL](https://www.codal.ir/) | established registry role | BLOCKED_FROM_RUNTIME | 503 |
| tsetmc | [Tehran Securities Exchange Technology Management](https://www.tsetmc.com/) | established registry role | BLOCKED_FROM_RUNTIME | 403 |
| majlis-research | [Iran Parliament Research Center](https://rc.majlis.ir/) | established registry role | BLOCKED_FROM_RUNTIME | 503 |
| planning-budget-org | [Iran Plan and Budget Organization](https://www.mporg.ir/) | established registry role | BLOCKED_FROM_RUNTIME | 503 |
| imf-weo | [IMF World Economic Outlook](https://data.imf.org/en/datasets/IMF.RES%3AWEO) | secondary_comparative | PUBLIC_PAGE_VERIFIED | 200 |
| worldbank-wdi | [World Bank World Development Indicators](https://api.worldbank.org/v2/country/IRN/indicator/FP.CPI.TOTL.ZG?format=json&date=2020:2025&per_page=100) | secondary_comparative | LIVE_INTEGRATION_VERIFIED | 200 |
| us-ofac | [U.S. Treasury Office of Foreign Assets Control](https://ofac.treasury.gov/sanctions-programs-and-country-information/iran-sanctions) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| us-eia | [U.S. Energy Information Administration](https://www.eia.gov/international/analysis/country/IRN) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| opec-asb | [OPEC Annual Statistical Bulletin](https://publications.opec.org/asb) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| irna | [IRNA](https://www.irna.ir/) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| academic-sid | [Scientific Information Database](https://www.sid.ir/) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| crossref-works | [Crossref Works metadata](https://api.crossref.org/works?query=Iran%20economy&rows=1) | established registry role | ENDPOINT_HTTP_VERIFIED | 200 |
| nobitex-announcements | [Nobitex public announcements](https://t.me/s/NobitexMarket) | established registry role | WEB_PREVIEW_ONLY | 403 |
| wallex-announcements | [Wallex public announcements](https://t.me/wallexchange/4964) | established registry role | WEB_PREVIEW_ONLY | 403 |
| tabdeal-announcements | [Tabdeal public announcements](https://t.me/s/tabdealplatform?before=10338) | established registry role | WEB_PREVIEW_ONLY | 403 |
| central-bank-uae | [Central Bank of the United Arab Emirates](https://centralbank.ae/umbraco/Surface/Exchange/GetExchangeRateAllCurrencyDate?dateTime=2026-11-27) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| coinbase-usdt-usd | [Coinbase Exchange USDT/USD ticker](https://api.exchange.coinbase.com/products/USDT-USD/ticker) | established registry role | PAYLOAD_SMOKE_VERIFIED | 200 |
| lbma-gold | [LBMA / ICE Benchmark Administration Gold Price](https://www.lbma.org.uk/prices-and-data/lbma-gold-price) | established registry role | PUBLIC_PAGE_VERIFIED | 200 |
| mehr-sci-cpi | [Mehr News Agency quoting SCI](https://www.mehrnews.com/news/6992806/%D9%86%D8%B1%D8%AE-%D8%AA%D9%88%D8%B1%D9%85-%D8%B3%D8%A7%D9%84%D8%A7%D9%86%D9%87-%D9%85%D9%87%D8%B1%D9%85%D8%A7%D9%87-%D8%A8%D9%87-%DB%B7%DB%B6-%DB%B8-%D8%AF%D8%B1%D8%B5%D8%AF-%D8%B1%D8%B3%DB%8C%D8%AF) | domestic_republication | LIVE_REPUBLICATION_VERIFIED | 200 |
| nerkhara | [NerkhAra](https://nerkhara.com/api/v1/latest/usd.json) | domestic_indicative_estimate | LIVE_INDICATIVE_INTEGRATION_VERIFIED | 200 |
| tabdeal | [Tabdeal public spot feeds](https://api1.tabdeal.org/r/api/v1/trades?symbol=USDTIRT) | domestic_direct_market | LIVE_INTEGRATION_VERIFIED | 200 |
| bitpin | [Bitpin public site data](https://api.bitpin.ir/api/v1/mth/matches/USDT_IRT/) | domestic_market_candidate | PAYLOAD_SMOKE_VERIFIED | 200 |
| iran-mercantile-exchange | [Iran Mercantile Exchange](https://dataapi.ime.co.ir/api/CDC/CDCContracts) | domestic_primary_candidate | BLOCKED_FROM_RUNTIME | 503 |
| iran-exchange-center | [Iran Exchange Center](https://www.ice.ir/) | domestic_primary_candidate | BLOCKED_FROM_RUNTIME | 403 |
| torob | [Torob](https://torob.com/) | consumer_basket_candidate | PUBLIC_PAGE_VERIFIED | 200 |
| digikala | [Digikala](https://www.digikala.com/) | consumer_basket_candidate | PUBLIC_PAGE_VERIFIED | 200 |
| divar | [Divar](https://divar.ir/) | consumer_basket_candidate | PUBLIC_PAGE_VERIFIED | 200 |
| bama | [Bama](https://bama.ir/) | consumer_basket_candidate | PUBLIC_PAGE_VERIFIED | 200 |

## Evidence and selection

[Phase 0 probes](../evidence/source_probes.json), [Phase 0.1 probes](../evidence/phase01/access_probes.json) and [Phase 0.1 live evidence](../evidence/phase01/live_runs.json) distinguish network responses from validated records. In particular, an HTTP 200 with a request-rejected body is a failure. Keep original/republished, official/market, observed/indicative and international data distinctions through storage and display. Report origin outages and use confirmed, authorized alternatives explicitly when needed. Review [source integration findings](../research/DOMESTIC_SOURCE_INTEGRATION.md) before promoting a source.

## Historical data and events

Live coverage, native units, availability, permitted evidence and downstream rights are documented in the [historical integration report](../research/HISTORICAL_ECONOMIC_MEMORY.md). See [captured origins](../evidence/phase02/access_probes.json) and [working evidence](../evidence/phase02/history_live.json). Global oil and gold use separate external reference series. The original SCI origin is still inaccessible. The historical aggregate is not a substitute for independently observed exchange execution.
