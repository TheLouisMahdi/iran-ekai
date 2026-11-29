# Licensing and attribution

Original project source uses Apache-2.0. The repository is currently private under D-023. Underlying citations, datasets, trademarks, model weights and service agreements carry their own terms. WDI and EIA data are included with attribution. Domestic run evidence retains validated coverage, citations and digest attestations. [LICENSE](LICENSE)

| Included material or tool | Source, version and license treatment |
|---|---|
| Original phase code and docs | Apache-2.0. Third-party models and projects are referenced with their own license notices. |
| Python standard library | Python Software Foundation License, Python 3.11+ compatibility target, verified runtime 3.12.14. https://docs.python.org/3/license.html |
| SQLite through Python | Public domain SQLite software. https://sqlite.org/copyright.html |
| jsonschema validation and test tooling | jsonschema 4.26.0, MIT upstream, plus focused RFC 3339 and RFC 3986 format validators and transitive dependencies installed separately. https://github.com/python-jsonschema/jsonschema. The local evidence file records installed package names and versions. |
| GitHub Actions | Workflow invokes separately fetched pinned checkout/setup actions. Their upstream code is not bundled. Pins are listed in evidence/ci_action_pins.json. |
| Annual WDI data evidence | World Bank: World Development Indicators: IMF International Financial Statistics, consumer price inflation for IRN (FP.CPI.TOTL.ZG), revision recorded in evidence. Indicator listed CC BY 4.0. Sources https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG?locations=IR and the exact URL inside evidence/worldbank_live_run.json. Original response bytes are unchanged. Canonical records and reported differences are derived by this project. License https://creativecommons.org/licenses/by/4.0/. World Bank dataset terms https://www.worldbank.org/ext/en/legal/terms-conditions/datasets. |
| USDT research and publisher links | Rights remain with respective authors and publishers. No historical quotes or posts are republished. Study and publisher citations are in the research and source registry. |
| Component shortlist | Evaluation only. Review exact selected release licenses, license compatibility, data rights and notices before integrating third-party code or a model. |

Provider plan terms, model weights, vendor quote rights and software copyright are separate. Review per-component and transitive obligations once a hosting or model path is selected.

Phase 0.1 adds optional PersianTools (MIT), tzdata (Apache-2.0), OpenPyXL (MIT), pypdf (BSD-3-Clause), and defusedxml (PSF-2.0), plus their install-time dependencies under separate notices. Exact installed metadata is recorded with Phase 0.1 verification. Reviewed PolyForm Noncommercial projects were not bundled as code, test fixtures or dependencies. Direct source data rights are documented separately in the Iranian registry. The NerkhAra facts require attribution, link and original publication time, and the Mehr article body and exchange response bodies are omitted from the handover.

Phase 0.2 introduces no new Python runtime dependency. Bundled Brent CSV and curated event data have [separate attribution](data/phase02/ATTRIBUTION.md). Third-party commercial feeds and workbooks remain referenced by source and hash. License of an interface or crawler does not grant market data reuse. Query permissions and provider eligibility remain scoped to the operator and intended use.
