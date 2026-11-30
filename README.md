# iran'eka'i

[داشبورد عمومی بازار](https://thelouismahdi.github.io/iran-ekai/) · [Public market dashboard in English](https://thelouismahdi.github.io/iran-ekai/en.html)

[Independent production audit](INDEPENDENT_AUDIT.md) · [Current release acceptance](UPDATED_FINAL_ACCEPTANCE_REPORT.md) · [Owner evaluation progress](https://iran-ekai-archive-pilot.poimu80.workers.dev/api/evaluation)

The private forecast workspace issues experimental daily predictions for Iranian USD, USDT and 18K gold. [Forecast architecture](PREDICTION_ARCHITECTURE.md) · [Measured acceptance](UPDATED_FINAL_ACCEPTANCE_REPORT.md) · [Calibration](FORECAST_CALIBRATION_REPORT.md).

**Intelligence Beyond Economics.**  
Technical identifier `iran-ekai`.

The verified checkpoint provides a local Persian and English dashboard, an attributed SQLite archive, a research watcher and search, a forecast ledger, and an optional owner console. The owner console provides a purchasing power calculator, evidence search and the recorded forecast ledger. The repository and GitHub Pages market dashboard are public. The Cloudflare owner dashboard requires sign-in. [Acceptance report](FINAL_ACCEPTANCE_REPORT.md)

The Cloudflare pilot updates currency, gold and coin prices on its own schedule and shows the national CPI collection status. Viewing either language requires the owner's Cloudflare Access sign-in. [فارسی](https://iran-ekai-archive-pilot.poimu80.workers.dev/fa) · [English](https://iran-ekai-archive-pilot.poimu80.workers.dev/) · [Market collection](docs/MARKET_REFRESH.md)

The private Worker runs opt-in Workers AI, structured economic tools, persistent private memory, research, forecasts and a financial workspace. The owner-approved rollout verified the native Cloudflare binding, a cited tool-backed reply, memory after reload and a stored preliminary research report. GitHub Pages publishes the market dashboard and [guest assistant](https://thelouismahdi.github.io/iran-ekai/chat.html). Anonymous chat uses a separate AI Worker, public sources and one bounded follow-up turn supplied by the current browser tab. Only aggregate daily model usage is persisted by the guest application. [Owner workspace](https://iran-ekai-archive-pilot.poimu80.workers.dev/owner) · [Production evidence](evidence/hosted_intelligence_release.json)

## Start the dashboard

After setup, run the following commands from the repository root. The listener is bound to your own computer.

```powershell
$iranEkaiPython = Join-Path $PWD '.venv/Scripts/python.exe'
$iranEkaiDb = './economic-memory.sqlite'
& $iranEkaiPython -m iran_ekai memory import-eia --db $iranEkaiDb --file './data/phase02/eia-brent-via-fred.csv' --proof './evidence/phase02/brent_archive.json'
& $iranEkaiPython -m iran_ekai memory import-events --db $iranEkaiDb --file './data/phase02/iran-events.json'
& $iranEkaiPython -m iran_ekai collect --db $iranEkaiDb --start-year 2020 --end-year 2025
& $iranEkaiPython -m iran_ekai serve --db $iranEkaiDb --port 8170
```

Open [the local dashboard](http://127.0.0.1:8170/). The archive includes Brent and timeline inputs. WDI retrieval is a separate network call. Configure a unique local owner token through the [secure handover](docs/SECURE_HANDOVER.md) to enable the fixed-scenario calculator.

See the [research watcher](docs/RESEARCH_WORKFLOW.md), [forecast evaluation](docs/FORECAST_EVALUATION.md), [model benchmarks](docs/MODEL_BENCHMARK.md), [network matrix](docs/NETWORK_ACCESS.md), [infrastructure cost report](docs/INFRASTRUCTURE_COST.md), [recovery guide](docs/RECOVERY.md), and [next actions](NEXT_ACTIONS.md).

D-019 governs domestic source authority. SCI originals lead official domestic inflation. Domestic market feeds and indicative estimates remain distinct. WDI is comparative.

## Setup and verification

Run from the extracted `iran-ekai` directory using PowerShell 7 and Python 3.11 or newer.

```powershell
$ErrorActionPreference = 'Stop'
Get-Command python | Out-Null
python -m venv .venv
if ($LASTEXITCODE -ne 0) { throw 'Could not create virtual environment' }
$iranEkaiPython = Join-Path $PWD '.venv/Scripts/python.exe'
& $iranEkaiPython -m pip install '.[domestic,documents,validation]'
if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed' }
& $iranEkaiPython -B scripts/verify.py
if ($LASTEXITCODE -ne 0) { throw 'Verification failed' }
```

## Iranian sources

The SCI original command needs a reviewed manifest with the actual PDF/XLSX checksum and metadata. Use the [configuration reference](config/CONFIGURATION_REFERENCE.md). Direct requests record failures. To import an authorized local copy, add `--file` and the actual file path.

```powershell
$ErrorActionPreference = 'Stop'
$iranEkaiPython = Join-Path $PWD '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $iranEkaiPython -PathType Leaf)) { throw 'Run setup first' }
$iranEkaiEvidence = Get-Content -LiteralPath './evidence/phase01/live_runs.json' -Raw | ConvertFrom-Json
$iranEkaiMehrUrl = ($iranEkaiEvidence.mehr.output.records | Where-Object kind -eq 'source_citation').payload.url
& $iranEkaiPython -m iran_ekai collect-domestic --source mehr-sci-cpi --allow-republication --url $iranEkaiMehrUrl --db './iran-ekai.sqlite'
if ($LASTEXITCODE -ne 0) { throw 'Explicit Mehr collection failed' }
foreach ($iranEkaiVenue in 'nobitex', 'wallex', 'tabdeal') {
    & $iranEkaiPython -m iran_ekai collect-domestic --source $iranEkaiVenue --db './iran-ekai.sqlite'
    if ($LASTEXITCODE -ne 0) { throw "Collection failed for $iranEkaiVenue" }
}
& $iranEkaiPython -m iran_ekai collect-domestic --source nerkhara --instrument gold-18k --db './iran-ekai.sqlite'
if ($LASTEXITCODE -ne 0) { throw 'Indicative collection failed' }
```

A successful command emits JSON `status: persisted`, source attribution and explicit freshness. The fixed Mehr URL reproduces a past release, so its freshness changes as time passes. The source access and redistribution terms are in the [integration report](research/DOMESTIC_SOURCE_INTEGRATION.md).

For an explicitly comparative WDI run, use the preserved command.

```powershell
$ErrorActionPreference = 'Stop'
$iranEkaiPython = Join-Path $PWD '.venv/Scripts/python.exe'
& $iranEkaiPython -m iran_ekai collect --db './iran-ekai.sqlite' --start-year 2020 --end-year 2025 --config './config/pipeline.example.toml'
if ($LASTEXITCODE -ne 0) { throw 'Comparative WDI collection failed' }
```

On Linux, use `.venv/bin/python` with the same arguments. WDI and the exchange/indicative collectors run on the Python standard library. Iranian publication dates need the domestic extra and original documents need the documents extra.

## Continue

- [Codex handover](HANDOVER_TO_CODEX.md) and [implementation status](IMPLEMENTATION_STATUS.md)
- [Architecture](architecture/SYSTEM_ARCHITECTURE.md) and [requirements](requirements/REQUIREMENTS_MATRIX.csv)
- [Iranian sources](docs/DATA_SOURCES.md), [USDT suspension study](research/USDT_MARKET_SUSPENSION.md) and [Phase 0.1 evidence](evidence/phase01/VERIFICATION.md)

## Phase 0.2 economic memory

Use the same virtual environment and a new or existing SQLite path. The bundled Brent data and curated events can be imported offline. The live commands use public authorized routes where available.

```powershell
$ErrorActionPreference = 'Stop'
$iranEkaiPython = Join-Path $PWD '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $iranEkaiPython -PathType Leaf)) { throw 'Run setup first' }
$iranEkaiDb = './economic-memory.sqlite'
& $iranEkaiPython -m iran_ekai memory import-eia --db $iranEkaiDb --file './data/phase02/eia-brent-via-fred.csv' --proof './evidence/phase02/brent_archive.json'
if ($LASTEXITCODE -ne 0) { throw 'Brent import failed' }
& $iranEkaiPython -m iran_ekai memory import-events --db $iranEkaiDb --file './data/phase02/iran-events.json'
if ($LASTEXITCODE -ne 0) { throw 'Event import failed' }
foreach ($iranEkaiSource in 'usd', 'aed', 'gold-18k', 'coin-emami', 'usdt', 'global-gold', 'pink-brent') {
    & $iranEkaiPython -m iran_ekai memory collect --db $iranEkaiDb --source $iranEkaiSource
    if ($LASTEXITCODE -ne 0) { throw "History collection failed for $iranEkaiSource" }
}
& $iranEkaiPython -m iran_ekai memory collect --db $iranEkaiDb --source wallex-usdt --from '2026-01-01' --to '2026-11-28'
if ($LASTEXITCODE -ne 0) { throw 'Wallex collection failed' }
```

Repeat the bounded Wallex command for other full years or use the scheduler example. Run the local commands below from the same PowerShell session after collection.

```powershell
$ErrorActionPreference = 'Stop'
& $iranEkaiPython -m iran_ekai memory moves --db $iranEkaiDb --series nerkhara.usd.utc-daily --from '2026-10-01' --to '2026-11-28'
if ($LASTEXITCODE -ne 0) { throw 'Dated move query failed' }
& $iranEkaiPython -m iran_ekai memory event-study --db $iranEkaiDb --series wallex.usdt.ohlcv.utc-daily --event-id 'wallex-usdt-planned-halt-2026-02-28' --anchor scheduled
if ($LASTEXITCODE -ne 0) { throw 'Event study failed' }
& $iranEkaiPython -m iran_ekai memory association --db $iranEkaiDb --series wallex.usdt.ohlcv.utc-daily --right nerkhara.usd.utc-daily --from '2026-01-01' --lag 2
if ($LASTEXITCODE -ne 0) { throw 'Association failed' }
& $iranEkaiPython -m iran_ekai memory tick --db $iranEkaiDb --config './config/history_scheduler.example.toml'
if ($LASTEXITCODE -ne 0) { throw 'Scheduler invocation failed' }
```

Use `--as-of` with an offset-aware timestamp to reconstruct known observations and events. Use `--strict-replay` on `event-study` to freeze the pre-event baseline. An older cutoff may return no rows when the data were first collected later. The scheduler command runs once and reports individual job states in JSON. Check `memory health` and the schedule config before using an authorized persistent timer.

To bridge a previously verified SCI/Mehr collection use `memory import-cpi --run-id ID --db PATH`, with the run ID returned by `collect-domestic` in the same database. To include a WDI run, explicitly add `--comparative`. [Historical evidence and source research](research/HISTORICAL_ECONOMIC_MEMORY.md)
