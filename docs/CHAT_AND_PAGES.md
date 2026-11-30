# Guest and owner chat

## Surfaces

| Surface | Host | Scope |
|---|---|---|
| Public markets and guest chat | GitHub Pages | `chat.html` and `en-chat.html` submit directly to the dedicated guest Worker. The interface keeps up to three bounded prior turns and the active forecast topic in volatile browser memory for follow-ups. |
| Guest inference | `iran-ekai-public-assistant` | Only `POST /api/chat` and its CORS preflight. No owner storage bindings or service credentials. Anonymous requests are throttled per visitor IP at the edge. Separate Durable Objects count daily inference calls and keep a public-data forecast ledger. Neither stores guest messages. At forty calls the assistant falls back to labeled public data answers. |
| Owner dashboard and chat | Existing Cloudflare Worker and owner-only Access policy | `/chat` is Persian, `/en/chat` is English and `POST /api/chat` answers with citations and explicit data gaps. |
| Market history | Existing MarketQuoteArchive SQLite Durable Object | `/market-history.json` returns up to 31 captured daily samples. |
| Python system of record | Existing Python and SQLite runtime | Research index, forecasting, official document imports and historically versioned data keep their existing interfaces. |

The rule-based fallback uses validated stored data and a bilingual query parser. It covers configured market instruments, latest verified SCI CPI, attributed Mehr republication, dated events, daily market samples, two-quote ratios, rial/toman conversion and purchasing power from supplied inflation. For example, ask `دلار چند است؟` and then `به ریال؟`. The browser keeps non-opted-in turns until navigation or reload.

The deployed Worker adds Workers AI to the same endpoint. Qwen 3.8 27B handles chat by default. Tools read markets, CPI, events, economic mechanisms, scored forecasts and 473 months of Brent prices aggregated from the recorded EIA/FRED capture. A historical window comparison labels the latest-only data and reports coverage. Tools perform arithmetic and opt-in public-keyword research through Mehr, IRNA and GDELT. Search entries are discovery leads. The Worker resolves references against tool evidence. The parser is labeled as a rule-based fallback. [Attribution](../data/phase02/ATTRIBUTION.md)

The same-origin JSON endpoint checks the Access audience and exact owner identity before reading input. Request size is limited to 4 KiB and questions to 420 characters. The development config defaults to disabled inference and research. The reviewed production config enables both. The owner's per-turn opt-in sends the question and up to four preceding model turns to Cloudflare. The server saves up to 60 opted-in turns in its SQLite Durable Object, including citations and execution traces. The owner can read and clear the saved conversation. Research web egress requires separate opt-in for chat. The runtime limits total model requests to eight turns per UTC day, counting research attempts, with at most five inference rounds and six tool calls per turn. The account-level Workers AI limits also apply. Only first-party scripts render responses as text. [Workers AI pricing and limits](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Daily collection

The existing market schedule saves at most one immutable sample per Tehran day, on the first successful fresh USD observation after 18:00 Tehran. It stores available non-stale prices with source clocks, and omits missing and stale values. The day and capture time differ from the source timestamp. This is an indicative snapshot taken during the evening, not a closing price. After a successful capture, the collector removes old entries outside the 365-day window in batches of up to 20. There is no fabricated backfill. The additional storage workload is bounded per day and the existing polling cadence is retained. A failed chat history read returns an explicit unavailable state.

## Verification and release

The candidate’s daily tick records source health and issues next-day USD persistence and median-drift estimates when the data support them. The forecast lab compares common scored dates and reports error and observed historical-band coverage. Bands remain uncalibrated. The same tick starts public research when enabled. The research model selects public search keywords and an evidence-backed question. Accepted preliminary reports retain the hypotheses, missing information, next test and publisher metadata. The owner can start the same once-per-UTC-day research path manually.

The bilingual `/owner` and `/en/owner` pages contain research, forecasts, the timeline, economic mechanisms, the financial profile and the operations monitor. The profile stores income, essential expenses, liquidity, obligations, horizon and risk preference. Scenario calculations use an explicit inflation assumption and stay inside the Durable Object. The profile never enters a model prompt. The operations panel shows daily inference usage, alert transitions and repair proposals that owners can accept for engineering review or defer. Code changes and releases follow owner approval.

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

On 2026-11-30 the candidate passed 35 Worker tests, 121 Python tests and a Wrangler dry run. Isolated `workerd` sent synthetic questions to the real Workers AI API, executed model-requested tools, stored a cited answer and recovered conversation and profile state after restart. A second live run returned attributed Mehr and IRNA leads from model-selected searches. Edge verified profile submission with Persian digits, the scenario result and reload, and both language routes. [Model benchmark](MODEL_BENCHMARK.md) · [Live evidence](../evidence/worker_live_verification.json)

The isolated owner-triggered research path also selected its own keywords and question. It recovered from two publisher 404s on the first query, found results in both feeds on the next query and saved a preliminary poultry self-sufficiency report citing IRNA. Its structured validation rejected earlier drafts containing model-supplied dates or numbers. The same-day duplicate was rejected. This verifies the research path in isolation. Scheduled execution on the production account remains open. [Live evidence](../evidence/worker_live_verification.json)

The same day, the research adapter searched the live Mehr and IRNA RSS endpoints for `نرخ ارز`. Each provider returned three distinct publisher URLs with publication dates and an RSS payload digest. This verified Windows egress and extraction. Hosted Worker egress and an autonomous model run remain pending. [Mehr RSS documentation](https://www.mehrnews.com/rss-help) · [IRNA keyword feed](https://www.irna.ir/rss?kw=%D9%86%D8%B1%D8%AE%20%D8%A7%D8%B1%D8%B2)

The owner-approved production rollout added `IntelligenceArchive` with inference flags off, checked owner access and reran the anonymous checks before activation. The enabled version retained both existing archive namespace IDs, both cron triggers, disabled previews and exact-owner Access. All eleven anonymous route checks redirected to Access. In the signed-in owner session Qwen used the native Workers AI binding to call `inflation` and `calculator`. The cited answer gave the correct synthetic purchasing power of 100,000 tomans. The first follow-up returned the explicit fallback. A later follow-up recovered the original synthetic identifier after reload. The live owner-triggered research path stored a preliminary report and kept four source leads. Market collection continued. The first scheduled intelligence tick and the longer acceptance window remain open. [Production evidence](../evidence/hosted_intelligence_release.json) · [Recovery and release gate](RECOVERY.md)

On 2026-11-30 GitHub reported a private repository, Pages disabled and a 404 on the Pages endpoint. The existing static workflow publishes only the explicit allowlist after a manual run when an eligible plan and publication are approved. The static landing page links to the Access-gated app. [GitHub Pages plans](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Publication setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

Production acceptance still requires hosted model and tool verification, measured forecast outcomes, advisory evaluation, wider independent sources, backup and restore, laptop-off observation and zero billed spend. The existing per-source rights and coverage limits still apply.
