# Domestic purchasing-power observations

| Candidate | Intended observation | Verification and bias |
|---|---|---|
| [Torob](https://torob.com/) | Advertised offer, matched product model and seller stratum | Compare availability, delivery and product variants. No authorized export verified. |
| [Digikala](https://www.digikala.com/) | Advertised retail price and package size | Seller, city, delivery fees, coupons and variants differ. No authorized data feed verified. |
| [Divar](https://divar.ir/) | Classified listings for used goods, property and vehicles | Relists, condition, geography and negotiations affect the sample. Avoid contacts and exact private addresses. |
| [Bama](https://bama.ir/) | Listed vehicle by year, trim, model and odometer cohort | Asking prices and listing selection differ from settlement. No completed transactions obtained. |
| [SCI table catalog](https://amar.org.ir/statistical-information) | Official selected food prices and CPI | Retain survey geography, weighting, base, unit and sampling method. SCI origin is blocked. |
| [IranGaah](https://irangaah.ir/stats/economy-prices) | Secondary Iranian compilation of official prices | Catalog candidate. Verify publisher metadata, terms and vintages for import. |

The [portable schema](../schemas/consumer-price-v1.schema.json) distinguishes listed amounts, advertisements, completed transactions with evidence and official aggregates with documented method. Store source, observation and retrieval times, product quality, variant, quantity, geography, seller stratum, availability and discount. Use a persistent variant ID. Preserve declared VAT, fees and eligibility policy. Track consent and coverage without exposing direct identifiers.

Start with fixed grocery packages and a preset sampling frame across city, retailer type and week. Freeze weights and product matching rules, record availability and failed observations, and report coverage. Compare fixed-basket matched items to authorized official data with dates, weights and methodology visible. Independent measurements retain **experimental index** status. No operational price collector or computed basket index is included.
