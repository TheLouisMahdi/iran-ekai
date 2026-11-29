# Checkpoint re-verification

Measured on 2026-11-29 on the Windows project host. Python 3.11.6 and Node 24.13.1 were already installed. The pinned optional Python dependencies were installed into an isolated virtual environment on `D:`. `pip check` passed.

| Check | Result |
|---|---|
| Original Phase 0.2 baseline | Source ZIP CRC and paths validated for all 106 entries. SHA-256 `871233e31e8736377b4e68eb30db9b42a82085203bb2ac8246533e35e76b35e3`. The fresh extraction passed 100 tests. The supplied architecture document matched the recorded digest. |
| Dependabot CI failure | Exact PR revision `553b1fb00540f23a961bc35e77560661c5671408` failed with `CI pin mismatch`. Applying the verifier fix to that revision passed all 119 tests. A mutable `actions/checkout@main` in a test copy of the release workflow was rejected. |
| Current suite | 121 Python tests, four recovery tests and five Worker tests passed. The archive export check matched the canonical records. |
| Forecast batch | Synthetic cases exercised two recorded scores, an older missing outcome, an unfinished target, a non-UTC-aligned interval, revised numeric values, idempotent retry and rollback after a write failure. The CLI against an empty database reported zero scores. |
| Local Worker build | Wrangler 4.169.1 dry run bundled 7.55 KiB, 3.07 KiB compressed, from the checked-in configuration with no provisioned bindings. |
| Local Worker HTTP | Configured simulated Access identity received HTTP 200 on `/`, `/fa`, `/style.css`, `/healthz` and `/snapshot.json`, and 404 on `/private`. The runtime without Access context returned 403 for all six paths, including with a client-supplied email header. |
| Account and provider | Edge showed Workers Free as the current plan and Zero Trust Free active in the owner-approved account. The terminal reached the API authentication boundary. Wrangler had no login at the time of these checks. No hosted access, source connectivity, charges or elapsed service uptime are established by this record. |
| Windows environment | Local Windows 11 terminal and local Edge were available. Windscribe is installed and its app was detected. Its connection state was inconclusive and its settings were left untouched. |

Provider references cover individual Worker Access policy and its local simulation. [Workers Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Zero Trust setup](https://developers.cloudflare.com/cloudflare-one/setup/)
