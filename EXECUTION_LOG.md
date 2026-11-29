# Execution log

## 2026-11-29 · Authoritative baseline

Validated and extracted the supplied Phase 0.2 archive. Input SHA-256 `871233e31e8736377b4e68eb30db9b42a82085203bb2ac8246533e35e76b35e3`. Verified phase contracts, source registry, evidence and 100 original tests in the Windows environment before modifying the retained project.

## 2026-11-29 · Integrated checkpoint

- Added `webapp.py` and packaged browser assets. Edge loaded the SQLite-backed briefing, switched to Persian RTL, and changed the chart to a 30-day window. The 390-pixel viewport showed a single-column card layout without body overflow. The language control, chart change and local browser observations are recorded separately.
- Added `research_index.py`, `forecast.py`, `forecast_cli.py`, `usdt_review.py`, and a provider-independent inference module. Read-only research was tested on live Crossref. Forecast and USDT outcomes remain evidence-gated.
- Added the local Worker, rebuildable comparison snapshot, SQLite backup/restore, threat model, dependency data and release procedures. Collected local Windows TLS and source diagnostics. The app inventory showed Edge and Windscribe. The accessible VPN view exposed no reliable connection state.
- Created one empty GitHub repository, then changed it to private immediately upon the owner's later instruction, before sending project code. The private project branch and the checkpoint archive identify the source commit.
- GitHub confirmed `main` on the private remote, with the first accepted implementation commit `e48860529596a7627e157f30a0c0771b18ca864e`. Dependabot alert enablement returned HTTP 204. Native branch protection returned HTTP 403 because this Free account keeps its repository private. The repository remains private and the plan remains Free. Hosted CI is available for qualified future runs. [GitHub branch protection](https://docs.github.com/rest/branches/branch-protection#update-branch-protection)

## 2026-11-29 · CI, forecast scoring and private pilot preparation

- Re-extracted and ran the authoritative baseline. All 100 tests passed. The supplied architecture digest matched the prior record.
- Fixed the workflow verifier and checked the exact failing Dependabot revision. Added bounded forecast batch scoring with one SQLite transaction. Added the Worker audience and owner checks while keeping both route switches disabled.
- The updated suites passed 121 Python, four recovery and five Worker tests. The local Wrangler checks authenticated only a simulated owner. The approved account showed both Free plans in Edge. [Re-verification record](evidence/continuation_verification.md)
- GitHub CI passed all four Windows and Ubuntu jobs. The release ZIP passed a clean extraction and the same application, recovery and Worker tests.
- Created the hosted Worker shell behind a single-owner Access policy, verified anonymous denial with previews disabled and added the two encrypted production bindings. The private pilot code upload awaits the scoped credential. No project paid services were activated. [Re-verification record](evidence/continuation_verification.md)

## 2026-11-29 · Hosted archive deployment

- Used the encrypted, Worker-scoped credential to upload the reviewed archive from commit `9ae535a` and assign 100% of traffic to the uploaded version. Verified the two encrypted bindings and disabled preview URLs through the Worker API.
- A fresh unauthenticated HTTPS session received a Cloudflare Access redirect on all six paths. The check with a client-supplied email header was also redirected. The signed-in owner session verified both language pages, Persian RTL and the archive health response. All six visible rows agreed across both languages and the JSON response. All 15 JSON fields matched the committed snapshot. [Deployment receipt](evidence/hosted_archive_pilot.json)

Resume using [current task](CURRENT_TASK.md), [next actions](NEXT_ACTIONS.md) and [recovery](docs/RECOVERY.md). For the exact revision use `git rev-parse HEAD` on the checkpoint branch. The official input is kept separately.

## 2026-11-29 · Official Iranian CPI collector

- Verified the complete original SCI PDF and four monthly national CPI values. CRC-verified the five relevant workbook entries. Windows CBI requests timed out.
- Deployed the SQLite-backed Durable Object and private Worker. An unauthenticated session was redirected on the new data route. All four GitHub CI jobs passed for both code revisions.
- Cloudflare executed two scheduled trials. Both persisted the origin TLS failures and kept the last official values. Replaced the trial schedule with the steady six-hour schedule. [Evidence](evidence/official_cpi_refresh.json)
