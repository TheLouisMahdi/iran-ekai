# Accounting and finance reference library

The assistant retrieves the bilingual review notes in [topics.json](topics.json) and cites the underlying documents from [sources.json](sources.json). The catalogue distinguishes publisher IFRS guidance, Iranian republications, and education. Verify the applicable reporting period and framework before using an accounting treatment for a filing. The notes are original summaries. Public source PDFs and HTML are local reference copies and are excluded from Git and deployment.

Run `node scripts/download_finance_sources.mjs` from the repository to refresh the sources. Optional arguments are source IDs. The download command records source URLs, hashes, timestamps and unavailable sources under `data/finance/snapshots/receipts.json`. It does not alter the assistant’s curated notes.

The finance calculation tool uses named numerical inputs and preserves their common currency. Periods and rates must match. Outputs cover gross and net margin, periodic inventory cost, straight-line depreciation, liquidity ratios, break-even, loan instalments, compounding, net present value, budgeting runway and equity. The planning notes use objectives, liquidity and risk. Update regulated facts separately from general educational formulas.

The Iranian archive indexes the 42 downloadable standards on the selected publisher's republication page, including withdrawn and historical editions when present. Numbered questions can retrieve a direct citation. The concise reviewed notes cover selected common procedures. The downloadable index is not a determination of current applicability.

The [1405 tax record](iran-tax-1405.json) cites the published budget circular and the VAT law reproduction. Treat the verified general VAT rate, the Article 101 exemption cap and the immovable-assets VAT exemption as separate rules. The assistant asks for context or abstains outside the reviewed scope.

The equity context compares a dated Tehran total-index close with indicative daily USD/toman means on common dates. The reported USD-adjusted move is the index factor divided by the FX factor. Housing needs a separately identified transaction series. The optional `node scripts/benchmark_equity_feature.mjs` run checks whether an archival weekly stock feature improves a simple USD forecast on the same chronological holdout. The archive is latest-vintage only and the candidate is kept outside the production numerical model unless independently validated.
