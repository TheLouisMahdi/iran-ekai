# Deployment and recovery

## Private archive pilot

The pilot serves the comparative WDI annual inflation archive for Iran, 2020 through 2025. `deploy/cloudflare/export_snapshot.py` reruns the baseline normalizer against the bundled captured publication, matches it to the receipt hash, and compares the canonical record contents. The export supplies the release and receipt clocks, CC BY 4.0 license, origin link and source scope. Its only inputs are three named evidence files.

From the repository root, use Python 3.11+ and Node 22.12+ with npm. The commands below assume Windows PowerShell 7. The checked-in config disables both `workers.dev` and preview URLs. Keep these settings while access is private.

```powershell
$env:PYTHONPATH = "src"
python -B deploy/cloudflare/export_snapshot.py --check
if ($LASTEXITCODE -ne 0) { throw "Snapshot verification failed." }
node --test deploy/cloudflare/worker.test.mjs
if ($LASTEXITCODE -ne 0) { throw "Pilot tests failed." }
$env:WRANGLER_SEND_METRICS = "false"
$pilotBundlePath = Join-Path ([IO.Path]::GetTempPath()) ("iran-ekai-pilot-" + (New-Guid))
npm.cmd exec --yes --package wrangler@4.169.1 -- wrangler deploy --config deploy/cloudflare/wrangler.toml --dry-run --outdir $pilotBundlePath
if ($LASTEXITCODE -ne 0) { throw "Pilot bundling failed." }
```

Use the approved Cloudflare account and the pinned Wrangler build. Upload the reviewed Worker with both URL settings disabled. In the Worker’s Access tab, apply a Worker-specific policy for all traffic and allow the designated owner. Set `OWNER_ACCESS_AUDIENCE` to that Access application's audience and `OWNER_ACCESS_EMAIL` to the exact owner identity using Worker secrets. Enable only the intended `workers.dev` route after checking the policy. Keep preview routes disabled. Retain the deployment version, owner instructions and credentials in private operational storage. [Protect one Worker](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker)

The current hosted shell was created through Cloudflare's all-traffic Access bootstrap. For this existing Worker, use a scoped Individual Workers Editor token and keep the current production bindings with `wrangler versions upload --keep-vars`. Promote the verified version with `wrangler versions deploy`. Confirm the Worker-specific policy, production URL and disabled previews again after deployment. [Worker permissions](https://developers.cloudflare.com/workers/authorization/workers/) · [Worker versions](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/)

The intelligence candidate adds the `IntelligenceArchive` SQLite class. A class lifecycle change requires an owner-approved `wrangler deploy`. Confirm all three SQLite class declarations, preserve owner secrets, and reconcile `workers_dev` with the active Access-protected production route. The development config disables that route and previews. Keep the existing cron triggers and disabled previews in the reviewed release configuration. Record the current deployment before applying the change. [Durable Object class lifecycle](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/)

From an independent connection, test authenticated and anonymous access first. With identity confirmed, verify `/`, `/fa`, `/snapshot.json` and `/healthz`. Confirm `upstream_probed: false`, snapshot digest agreement and `/private` returning 404 after authentication. Record HTTPS status, UTC timing, response classification and the selected Free plan. [Deployment settings](https://developers.cloudflare.com/workers/wrangler/configuration/) · [Cloudflare sign-up](https://dash.cloudflare.com/sign-up)

For an access incident, disable the route and preview URLs in the Worker settings first. To redeploy, choose an approved commit with the in-Worker identity check, regenerate the verified snapshot and test both languages and the source hash. Verify the Worker-specific Access policy and configured audience and email before enabling the route again. Track the version and incident dates in the private inventory. [Workers versioning](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/)

## SQLite backup and restore

Use a private, encrypted or access-controlled volume supporting hard links. Keep backups and a separately retained digest in owner-controlled storage. Give write access only to authorized operators. SQLite's online backup API captures committed data when the live database uses WAL. The helper stages a standalone snapshot, flushes the file, checks SQLite integrity and foreign keys, and atomically publishes a new file. It refuses to replace an existing destination. [SQLite online backup](https://www.sqlite.org/backup.html)

```powershell
python -B deploy/backup_sqlite.py "$env:IRAN_EKAI_DB" "D:/PrivateIranEkaiBackups/ekai-utc-backup.sqlite"
```

Record the JSON SHA-256 alongside the backup in the private inventory. To restore, stop the affected application process, hold the original database and sidecars for incident analysis, and restore to a new path. Test that path in an isolated local application before configuration cutover. Replace the example file names and provide the trusted recorded digest as `$approvedBackupSha256`.

```powershell
python -B deploy/backup_sqlite.py "D:/PrivateIranEkaiBackups/ekai-utc-backup.sqlite" "D:/IranEkaiRestores/ekai-restored.sqlite" --expected-sha256 $approvedBackupSha256
```

After restore, verify table counts, the most recent source and scheduler clocks, representative data provenance, forecast and evaluation states, and private/public access controls. Keep the prior database until the run and a new backup both succeed. Record measured recovery and data-loss windows rather than promising a failure-free restart. When a deployment has multiple SQLite stores, quiesce writes before coordinated backup and test every store. Audit a future hosted database with its own provider-native export, retention and restore procedure.

### Executed recovery drill

On Windows with SQLite 3.42.0, the offline drill persisted the actual captured WDI response and seven canonical records into a temporary source database. Its online backup and verified restore produced identical SHA-256 `a3ad00dee59c31341447e262550094175dbe8e6ab804babffbd968001e602514`, with successful integrity and foreign-key checks. The restored database retained one collection run, six observations and one citation. The raw publisher payload matched the evidence SHA-256 `db323a3b46a053fd3d7de5afaa964a8d5fed0240406670b27fb3db3e1185ce54`. Four local recovery tests passed, including an open WAL with uncommitted changes, failed digest, invalid foreign keys and preservation of an existing destination. [Restored evidence source](../evidence/worldbank_live_run.json)

The intelligence candidate stored a synthetic profile, stopped the isolated runtime, copied its SQLite directory, checked identical digests and started a fresh Worker from the copy. The restored private endpoint returned the expected profile. Hosted point-in-time recovery requires a separate authorized drill. [Live evidence](../evidence/worker_live_verification.json) · [Durable Object SQLite recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

## Access and credential handover

Keep the private account inventory in owner-controlled secure storage. Include provider, use, role, Free plan, verification state and recovery method with secure references to credentials. Maintain multi-factor recovery codes separately from day-to-day sessions. Preserve the previous session until new access works. Rotate the initial Gmail password in the owner-controlled provider page, supersede service tokens one at a time, run checks with replacement tokens, then revoke prior tokens, OAuth grants and redundant sessions in the relevant provider security settings. Keep a change journal with no credential values. Public archives and GitHub contain no private inventory or tokens.
