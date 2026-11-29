# Domestic source integration

Evidence date 2026-11-29. Phase 0.1 enforces D-019. The World Bank is available by its original comparative command. A failed direct SCI run never triggers an international or republication run.

| Priority | Result | Authority and limitations |
|---|---|---|
| A, official CPI original | **Blocked** from the measured runtime. Fixed-route PDF and authorized local PDF/XLSX imports implemented and exercised with synthetic tests. | Portal, direct PDF and national/urban/rural catalog routes returned 503. Initial response described a remote connection failure. Later direct commands timed out. The underlying cause or geography is unconfirmed. |
| A, domestic statistics pipeline | **Live verified** Mehr full article and six SCI-attributed Mehr 1405 observations. | National CPI level, month-on-month, year-on-year, 12-month average and two broad monthly group figures. The article's timestamps are retained. The original release clock and base year are unknown. Aban 1405 was unavailable as an original in this run. |
| B, FX and gold | **Live verified** NerkhAra JSON for 11 allowlisted instruments. | USD is a source average. AED and EUR returned derived rates. Gold includes 18K and 24K per gram and melted gold per mesghal. Coin variants remain distinct. All are indicative estimates. |
| B, direct quotes | **Blocked or rights pending** for TGJU, Bonbast, CBI, Iran Exchange Center and IME. | TGJU expressly restricts reuse of prices/data. Bonbast has use restrictions. CBI returned a request-rejected HTML body with HTTP 200. Exchange Center returned 403 and IME contract API returned 503. |
| C, USDT | **Live verified** public book and completed-trade pipelines for Nobitex, Wallex and Tabdeal. | Each feed showed recent executions. No status endpoint proved current matching state. Wallex and Tabdeal public books lack origin timestamps. |
| C, other exchanges | Bitpin public book and trade JSON payload probes succeeded. | Provider-supported documentation and terms for the web routes remain pending. No configured Bitpin adapter. |
| D, real purchasing power | Design and source review. | No marketplace price collections were conducted. See [consumer basket design](CONSUMER_BASKET_DESIGN.md). |

See [live runs](../evidence/phase01/live_runs.json), [access probes](../evidence/phase01/access_probes.json) and [verification](../evidence/phase01/VERIFICATION.md). These are measurements of collection and provenance. They do not establish forecasts or executable prices.

## A. CPI and authorized access

Prioritize the [SCI monthly catalog](https://amar.org.ir/statistical-information/statid/58298), [Mehr 1405 PDF](https://amar.org.ir/Portals/0/Articles/shg0507.pdf) and authorized downloads bound by SHA-256. Candidate national, urban and rural catalog IDs are 28579, 28595 and 28569. A catalog ID may later point to a revised file. Preserve the document URL, hash and year. The file import binds worksheet cells or PDF data rows to Solar Hijri months, geography, group, metric, base year and methodology. Food, housing, transportation, province, residence and deciles can be mapped when actual official tables are available. Those extra dimensions have yet to pass a real original-input run. Unknown or ambiguous PDF layout fails explicitly.

The [Mehr article](https://www.mehrnews.com/news/6992806/نرخ-تورم-سالانه-مهرماه-به-۷۶-۸-درصد-رسید) displayed ۶ آبان ۱۴۰۵، ۱۵:۴۸ and carries publication and revision clocks. These are Mehr times. Original SCI base, date, further geography and table coverage are unknown. Use an explicitly marked and unconfirmed-base republication series. Compare source, reference period and methodology before comparing figures. A copy from the same SCI upstream does not corroborate SCI independently.

Options are a directly delivered authorized file, a publisher-approved mirror with matching hash or independently eligible optional laptop collection. [IranGaah](https://irangaah.ir/stats/economy-prices) is a candidate secondary statistical catalog. Metror's tested site did not load in this runtime. Verify usage and publisher metadata before adding them. Keep CBI CPI distinct from SCI.

## B. Market regimes and rights

[NerkhAra API terms](https://nerkhara.com/en/api/) allow use with attribution, link and publisher time. The adapter retains these. Its [methodology](https://nerkhara.com/en/methodology/) describes sources including TGJU and Bonbast and identifies averaged and derived values. Underlying publisher entitlements remain unconfirmed. Review those before broader production publication. NerkhAra cannot independently corroborate a component supplier. Store stale flags and publisher times independently of retrieval. AED and EUR derived references differ from observed free-market quotes. Melted gold is per mesghal. Purity is explicit only for the 18K and 24K gram series.

[TGJU terms](https://www.tgju.org/terms) restrict copying and use of price data without authorization. Public visibility and robots entries confer no such permission. [Bonbast terms](https://www.bonbast.com/disclaimer) restrict sharing and public extraction. The paid offering was excluded. Official, administered, negotiated, free-market and derived references remain separate regimes. No indicative price can establish fillability.

## C. USDT venue behavior

The collector uses documented public GETs without credentials or trading permissions. Nobitex's USDTIRT trades and book here are in rials. Wallex and Tabdeal return toman. Recent positive-volume trades are matching evidence at their event time. A book timestamp carries only book freshness. A missing book timestamp stays unknown. A dated reviewed venue restriction makes prices stale for current use. A trade after the restriction's effective time is reported as a conflict. The volume field sums the observed sample in the configured time window, without inferring a complete tape or a 24-hour amount. Candles, status automation and sustained depth capture are pending. Verify the historical endpoint's units independently of trade/book units.

The public information work involved no accounts, transfers or transactions. Review production eligibility and data rights given [OFAC 2026 guidance](https://ofac.treasury.gov/faqs/added/2026-06-02) and [later actions](https://ofac.treasury.gov/recent-actions/20261104), including jurisdiction-specific and provider restrictions. The API docs license does not grant reuse of market data. Original documentation includes [Nobitex](https://github.com/nobitex/docs-api/blob/d5330f026fda422f4f7c4ac3b8f1c8e9be3ee681/source/includes/_market_data.md), [Wallex](https://api-docs.wallex.ir/) and [Tabdeal](https://docs.tabdeal.org/). The handover contains limited numerical facts, source URLs and raw hashes. Full responses stay in the collector's private local storage where permitted.

## GitHub source inspection

Collected from original projects on 2026-11-29. [Pinned evidence](../evidence/phase01/repository_review.json) gives commit/file links, versions, dependencies and last inspected commit dates. These dates do not prove support. Inspection was static. No third-party repo code, test fixtures or hosted MCP server was executed or integrated.

| Candidate | Actual code and provenance | License and decision |
|---|---|---|
| [iran-mcp](https://github.com/sepehr071/iran-mcp) | Catalog generator, server manifest and third-party hosted routes. Execution scope varies with the selected server. | PolyForm Noncommercial. Discovery only. |
| [amar-mcp](https://github.com/sepehr071/amar-mcp) | DNN catalog IDs, document link extraction, workbook/PDF paths. Uses MCP, HTTPX curl transport, OpenPyXL, pypdf and xlrd. Custom certificate material, browser impersonation and optional proxy rotation were present in transport. | PolyForm Noncommercial. Use public reference routes after review. No copied code or transport circumvention. |
| [iran-crypto-mcp](https://github.com/sepehr071/iran-crypto-mcp) | Exchange mappings, symbol and denomination conversions, stats and candle readers. Mix of documented and frontend routes. Browser transport and proxy selection present. | PolyForm Noncommercial. Endpoint research only. Prefer official unauthenticated API documentation. |
| [tgju-mcp](https://github.com/sepehr071/tgju-mcp) | HTTP source hosts, instrument naming and live web feed candidates. | PolyForm Noncommercial. TGJU reuse restrictions block adoption. |
| [tsetmc-mcp](https://github.com/sepehr071/tsetmc-mcp) | CDN API and exchange pages, typed price/status tools, browser impersonation and optional rotating proxy. | PolyForm Noncommercial. Defer pending data rights and eligible route. |
| [codal-mcp](https://github.com/sepehr071/codal-mcp) | Search and document hosts, HTML and attachment formats, browser/proxy handling. | PolyForm Noncommercial. Discovery only. Use authorized filings and isolated parsing later. |
| [ime-mcp](https://github.com/sepehr071/ime-mcp) | IME auction/ASMX and CDC certificate endpoints, HTTPX/curl transport and proxy controls. Represents exchange instruments rather than street quotes. | PolyForm Noncommercial. Tested IME candidates unavailable. |
| [divar-mcp](https://github.com/sepehr071/divar-mcp) | Public-facing gateway, location and listing tools. Listing state and post details introduce bias/privacy exposure. | PolyForm Noncommercial. Defer to authorized access and small consented sample. |
| [nobitex/docs-api](https://github.com/nobitex/docs-api) | API specifications for v3 order book, v2 public trades and UDF OHLC. No token required for the documented book/trade routes. | Apache-2.0 documentation. Read source specifications directly. Market data entitlements are separate. |
| [ARahimiQuant/finpy-tse](https://github.com/ARahimiQuant/finpy-tse) | Exchange-derived symbols and history. Some paths use legacy HTTP and broad Python dependencies. HEAD reviewed dates to 2024. | BSD-3-Clause. Alternative for research, no adoption. |
| [m-ahmadi/exref](https://github.com/m-ahmadi/exref) | Miscellaneous reference project, including TSETMC JS examples. No maintained typed data adapter established. | MIT root license. Historical reference only. |

## Continuation

Obtain and verify a rights-cleared original SCI release, check its latest base and exercise the actual file mapping. Seek explicit production permissions for domestic market providers. Add historical candles and a dated market status feed after verifying units, legal terms and ongoing availability. Verify regional egress and preserve negative results. Keep laptop collection optional.
