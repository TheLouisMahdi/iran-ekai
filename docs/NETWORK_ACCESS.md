# Network accessibility

Checks ran from the Windows project environment on 2026-11-29. Edge and Windscribe were present. The VPN panel exposed no conclusive connection state, and the connection configuration was left as observed. These tests used ordinary validated HTTPS over the active Windows route. The initial probes preceded the hosted collector. The subsequent official CPI rollout is recorded below. [DNS and TLS evidence](../evidence/network_diagnostics.json)

| Source | Windows HTTP or application outcome | Response and permitted route | Hosted |
|---|---|---|---|
| [SCI original report](https://amar.org.ir/Portals/0/Articles/shg0507.pdf) | DNS returned an address. TLS ended with `SSLEOFError` on the direct probe. The CLI returned exit 2 after retries, with no HTTP status. | Authorized original download or approved local import when available. Original content and metadata remain unverified. | Unmeasured |
| [Mehr SCI republication](https://www.mehrnews.com/news/6992806) | Explicit secondary collection persisted six observations and one citation | The original producer and the Iranian republication remain separate. | Unmeasured |
| [WDI public API](https://api.worldbank.org/v2/country/IRN/indicator/FP.CPI.TOTL.ZG?format=json&date=2020%3A2025&per_page=100) | Successful validated collection through TLS 1.3, six annual observations and a citation | No key for this route. Comparative only. | Unmeasured |
| [NerkhAra USD](https://nerkhara.com/api/v1/history/usd.json) | Successful validated TLS 1.3 CLI collection, 3,716 accepted rows | Indicative estimates retain origin and digest. Reuse rights require source-specific review. | Unmeasured |
| [Wallex](https://api-docs.wallex.ir/) | Successful TLS 1.3 candle request, 28 November daily observations | Public read-only history. Matching, market depth and liquidity require separate evidence. | Unmeasured |
| [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | Successful TLS 1.3, 12 English-query and seven Persian-query records | Anonymous bibliographic discovery. Source access and publication rights beyond metadata remain separate. | Unmeasured |
| [EIA Brent through FRED](https://fred.stlouisfed.org/series/DCOILBRENTEU) | Attributed offline import, 10,310 rows | Bundled public reference series and capture proof. | Unmeasured |

The quoted source outcomes reflect each named route and payload scope. Host reachability does not establish account eligibility, region support or automated reuse rights. The comparative WDI archive performs no origin requests. The separate official CPI collector is hosted on Cloudflare. Windows later retrieved the complete Mehr 1405 primary PDF, and five verified workbook entries reproduced the four official readings to publication precision. The CBI probe timed out. [Official CPI rollout](../evidence/official_cpi_refresh.json)
