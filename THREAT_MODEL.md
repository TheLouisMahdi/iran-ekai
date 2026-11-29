# Threat model

| Boundary | Threat | Implemented control | Open verification |
|---|---|---|---|
| Publishers to acquisition | Poisoned payload, wrong units, forged clock, redirects | Fixed routes, byte limits, validation, raw hashes and versioned records | Hosted connectivity and entitlement |
| Evidence to composition | Prompt injection, unsafe HTML or exposure | Inert text, origin citations, DOM text nodes, CSP, model interfaces without tools | Adversarial Persian evaluation and hosted ingress |
| Browser to owner tools | Credential guessing or cross-origin requests | Dedicated token, loopback/HTTPS transport, bounded attempts, no-store and bounded JSON | Hosted identity, revocation and durable per-identity limits |
| SQLite to browser | Exposure of imports or files | Read-only connection, fixed routes, source and curated record allowlists | Review each added source |
| Personal finance inputs | Exposure in logs, caches or model providers | POST body, in-memory calculation, separate inference | Hosted retention and access audit |
| Build and repository | Supply-chain change or unreviewed release | Pinned actions, dependency review and private visibility | Hosted branch controls and production approval |
| Forecasts and advice | Leakage or misplaced certainty | Immutable forecast ledger, reviewable cutoffs and descriptive classifications | Outcome accumulation, calibration and advisory review |
