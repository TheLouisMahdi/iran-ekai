# Test plan

See `../evidence/VERIFICATION.md` for measured Phase 0 results. Later manual gates stay open until artifacts exist.

| ID | Method | Expected |
|---|---|---|
| T-SCHEMA | Meta-validate Draft 2020-12, test all variant shapes and semantic boundaries | Reject malformed currencies, quote ordering, horizon and cutoff mismatches, unreliable executable quotes |
| T-UTIL | Unit tests and known results | Exact rial/toman conversion, signed percentages, unit-safe cross rates, defined metrics and missing/stale handling |
| T-USDT | Deterministic isolated rate scenarios | Correct direct/AED bands, provenance, age/skew gates, and comparative divergence with indicative label |
| T-PIPE | Fixture-based HTTPS transport and temporary DB tests | Validation, retry eligibility, atomicity, payload deduplication, provenance, explicit failure categories |
| T-LIVE | Run standard CLI against public WDI route | Confirm real response, schema validity, output, persisted raw rows and repeatability, or preserve actual blocker |
| T-DATA | Review source registry and probe log | Every source tagged with availability and rights independently, no automatic ingestion without a green gate |
| T-PACK | Clean extraction and static checks | ZIP integrity, no caches/secrets, all declared files and reproducing commands present |
| T-ID | Review identity and owner decisions | Name matches spelling and owner records. All decisions appear in matrix and handover |
| T-OPS | Later quota, off-laptop and restore drill | Proposed 30 days of 1 public job/day with at least 29 successful same-day runs, tracker reports zero billed spend, latest result recoverable from backup. Owner can revise targets before we test |
| T-PRIVATE | Later negative access and logging tests | Unauthenticated and cross-role access denied, no private data exported, scopes and production changes audited |
| T-UI | Later mobile and desktop accessibility tests | Persian RTL and English LTR, keyboard flow, numeric units and freshness clear across approved screens |
| T-ADVICE | Later mock advice scenarios and policy audit | Citations and uncertainty present, abstentions appropriate, no transaction or custody capability |
| T-SCI | Later frozen replay and outcomes audit | Compare naive and candidate baselines with vintage-aware rolling origin, locked holdout, all outcomes and assumptions retained |
| T-CHANGE | Later branch and release protection integration test | Untrusted PR has no write permissions or secrets, production changes need owner approval |
| T-IRAN-POLICY | Run explicit source role and selection regressions | No comparator substitution, no stale or unlicensed choice, no double count and no incompatible merge |
| T-IRAN-CPI | Exercise workbook/PDF parsing, validate live Mehr normalization and record original-origin failures | Base years remain isolated, publication times/unknowns retained, no silent fallback. Direct SCI remains blocked until original bytes pass validation |
| T-IRAN-MARKET | Execute public adapters and fixtures for stale books, trades and official venue restriction notes | Native denom, attribution and availability survive storage. Old trades stay stale, indicative remains indicative and public samples retain their clocks |
| T-IRAN-CALENDAR | Test Solar Hijri leap year, month/year boundaries, legacy DST and localized decimals | Persian and Arabic digits parse, valid dates map exactly, malformed numbers/clock states fail |
| T-HISTORY | Run historical adapters, reject invalid timestamps and compare archive integrity | Verified source bytes normalize only complete periods, with coverage and failures reported |
| T-MEMORY | Query across capture times and preserved revisions | No data before capture, idempotence, native series metadata stable |
| T-EVENTS | Import and query dated documented events and contradictory variants | Scheduled time and actual time independent, events unavailable before evidence |
| T-ANALYSIS | Verify gap-aware returns, lead-lag, abnormal return baselines and replay outcome | Samples align, correlations remain descriptive, missing pre-event vintage abstains |
| T-SCHED | Exercise live single tick and simulated failures, lease expiry and quota | Persistent checkpoint, no redundant same-interval work, retries bounded |
| T-CPI-BRIDGE | Import a verified Iranian CPI collection run and exercise comparative guard | Secondary source, period and release metadata preserved. Direct original test accurately reports access failure |
| T-ENV | Inventory authorized terminals, window services and route diagnostics | Identify local Windows vs hosted source access and report measured failures |
| T-VISIBILITY | Query repository metadata and review hosting exposure | Only the designated GitHub repository exists for the project, visibility PRIVATE, and hosted routes require approved private access |
| T-OBSERVE | Save one record per day from hosted production below the budget | At least seven observed days, reported origin and auth outcomes and measured service charge |
| T-RESTORE | Verify source database, run consistent backup and restore into a fresh destination | Integrity and foreign keys pass, counts and raw provenance match |
| T-HOSTED-LLM | Send fixed Persian economics prompts to hosted models and exercise structured calls with synthetic data | Record scores, provider errors, tool names, outputs and evidence IDs |
| T-CHAT-MEMORY | Exercise opted-in turns, reload the front end and restart the runtime using the same storage | Retained context feeds the follow-up, anonymous reads fail and owner clearing removes the saved transcript |
| T-DYNAMIC-RESEARCH | Search Iranian sources with model-generated public keywords and compare conflicting results | Retain retrieval and publication dates, publisher URLs and digests. Mark unresolved disagreements and missing evidence |
| T-WORKER-INTEGRATION | Bundle existing and new bindings, test the private route with actual inference in isolation, then verify the approved release | Existing archives and access policy remain intact. The model selects real tools and evidence survives the next request |
