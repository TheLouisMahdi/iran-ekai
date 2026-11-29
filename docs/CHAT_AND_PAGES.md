# Owner chat and GitHub Pages

## Surfaces

| Surface | Host | Scope |
|---|---|---|
| Landing page | GitHub Pages when enabled | Only the two static files in `site/`. Links lead to authenticated dashboard and chat. |
| Dashboard and chat | Existing Cloudflare Worker and owner-only Access policy | `/chat` is Persian, `/en/chat` is English and `POST /api/chat` answers with citations and explicit data gaps. |
| Market history | Existing MarketQuoteArchive SQLite Durable Object | `/market-history.json` returns up to 31 captured daily samples. |
| Python system of record | Existing Python and SQLite runtime | Research index, forecasting, official document imports and historically versioned data keep their existing interfaces. |

The chat uses validated stored data and a bilingual query parser. It supports USD, AED, EUR, USDT, gold and the other configured instruments, latest verified SCI CPI, attributed Mehr republication, dated event evidence, daily market samples, suitable two-quote ratios, rial/toman conversion and purchasing power from a supplied inflation rate. For example, ask `دلار چند است؟` and then `به ریال؟`. Follow-up context is the previous instrument when the answer concerned one instrument. Other questions yield a supported-topics prompt or an explicit missing-data result. The browser keeps the transcript only until navigation or reload. There is no external model invocation and no account or API fee for the chat engine itself.

The same-origin JSON endpoint checks the existing Access application audience and owner identity before processing an input. Size is capped at 4 KiB and the question at 420 characters. The app does not store or log questions, and uses first-party scripts and plain text rendering. Runtime and provider access logs are governed separately. Event records are from the reviewed project archive. They distinguish announcements and realized events. The chat does not infer causality or reopening prices, generate probabilities, or take financial actions.

## Daily collection

The existing market schedule saves at most one immutable sample per Tehran day, on the first successful fresh USD observation after 18:00 Tehran. It stores available non-stale prices with source clocks, and omits missing and stale values. The day and capture time differ from the source timestamp. This is an indicative snapshot taken during the evening, not a closing price. After a successful capture, the collector removes old entries outside the 365-day window in batches of up to 20. There is no fabricated backfill. The additional storage workload is bounded per day and the existing polling cadence is retained. A failed chat history read returns an explicit unavailable state.

## Verification and release

From the repository root in PowerShell 7, with Node and the existing Python environment available:

```powershell
$ErrorActionPreference = 'Stop'
npm --prefix deploy/cloudflare ci --ignore-scripts --no-audit
if ($LASTEXITCODE -ne 0) { throw 'Worker dependencies failed' }
npm --prefix deploy/cloudflare test
if ($LASTEXITCODE -ne 0) { throw 'Worker tests failed' }
& ./.venv/Scripts/python.exe -B scripts/verify.py
if ($LASTEXITCODE -ne 0) { throw 'Python verification failed' }
```

After owner-approved deployment to the existing Worker, independently verify anonymous denial on both chat pages and the API. In the owner session send a market question, follow with a unit conversion, ask for SCI inflation and test a missing historical day. Verify the first genuinely collected market sample after the next Tehran evening and inspect the stored clocks.

Only an eligible GitHub plan can enable Pages on this private personal repository. A private source repository may serve a public Pages site. The static landing page includes links to the existing Access-gated app. GitHub Actions publishes only the explicit allowlist after a manual run on the default branch and is used only for release. Enable GitHub Actions as the Pages source, then dispatch `Publish GitHub Pages entry`. [GitHub Pages plans](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Publication setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

The deterministic chat remains useful as a fallback for future evaluated inference. Production acceptance still requires persistent full-platform execution, real forecast outcome tracking, model and advisory evaluation, wider independent sources, backup and restore, laptop-off observation and zero billed spend. The existing per-source rights and coverage limits still apply.
