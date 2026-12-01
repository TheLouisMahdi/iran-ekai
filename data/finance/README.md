# Accounting and finance reference library

The assistant retrieves the bilingual review notes in [topics.json](topics.json) and cites the underlying documents from [sources.json](sources.json). The catalogue distinguishes publisher IFRS guidance, Iranian republications, and education. Verify the applicable reporting period and framework before using an accounting treatment for a filing. The notes are original summaries. Public source PDFs and HTML are local reference copies and are excluded from Git and deployment.

Run `node scripts/download_finance_sources.mjs` from the repository to refresh the sources. Optional arguments are source IDs. The download command records source URLs, hashes, timestamps and unavailable sources under `data/finance/snapshots/receipts.json`. It does not alter the assistant’s curated notes.

The finance calculation tool uses named numerical inputs and preserves their common currency. Periods and rates must match. Outputs cover gross and net margin, periodic inventory cost, straight-line depreciation, liquidity ratios, break-even, loan instalments, compounding, net present value, budgeting runway and equity. The planning notes use objectives, liquidity and risk. Update regulated facts separately from general educational formulas.

The Iranian archive indexes the 42 downloadable standards on the selected publisher's republication page, including withdrawn and historical editions when present. Numbered questions can retrieve a direct citation. The concise reviewed notes cover selected common procedures. The downloadable index is not a determination of current applicability.
