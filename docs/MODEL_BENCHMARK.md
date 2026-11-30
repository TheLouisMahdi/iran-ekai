# Persian economic reasoning benchmark

The frozen `fa-econ-smoke/1` suite tests eight Persian cases covering rial and toman, cross-rates, purchasing power, returns, vintage reasoning, execution evidence, causal abstention and inert quoted text. Exact answer scoring normalizes Persian and Arabic digits and grouping. Cases use disclosed examples and synthetic values in testing only.

Qwen3 0.6B was evaluated through Ollama 0.40.16 on Windows with the GeForce GTX 1650 Ti. The local model digest was `7df6b6e09427a769808717c0a93cadc4ae99ed4eb8bf5ca557c90846becea435`. Ollama reported about 586 MB VRAM at a 2,048-token context after loading. [Ollama chat API](https://docs.ollama.com/api/chat) · [Model](https://ollama.com/library/qwen3:0.6b) · [Qwen license](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF)

| Model and attempt | Completed | Exact matches | Median completed duration |
|---|---:|---:|---:|
| Qwen3 0.6B, initial process load | 4/8 | 2/8 | 0.166 s |
| Qwen3 0.6B, model resident | 8/8 | 2/8 | 0.081 s |
| Qwen2.5 1.5B Q4_K_M, after prewarm | 8/8 | 4/8 | 0.277 s |

Both models remain unqualified for an assistant release. Completed-response medians exclude unavailable calls. The initial Qwen2.5 attempt occurred while the weights were downloading, so it records deployment availability and contributes no score. The published model artifact has the digest prefix `65ec06548149` and uses Apache-2.0. A hosted model, broader Persian financial rubric, source-grounded reasoning, context scaling, cold-load profiling and human review remain open. [Ollama model artifact](https://ollama.com/library/qwen2.5:1.5b) · [Qwen model card](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct)

Reproduce using `python -B scripts/benchmark_models.py --port 11437 --model qwen2.5:1.5b --out benchmark.json` after installing the selected model on an authorized local Ollama instance. The provider-independent boundary includes an optional Workers AI adapter for explicitly public benchmark cases once Free eligibility is verified. [Qwen3 initial](../evidence/model_benchmark.json) · [Qwen3 warm](../evidence/model_benchmark_warm.json) · [Qwen2.5 unavailable attempt](../evidence/model_benchmark_qwen25.json) · [Qwen2.5 warm](../evidence/model_benchmark_qwen25_warm.json)

## Hosted test status

On 2026-11-30 GPT-OSS 20B and GPT-OSS 120B each passed all eight cases in a single batched Persian request in Cloudflare AI Playground. Both had source retrieval disabled for this comparison. This run covers exact answers with synthetic inputs. It does not establish throughput, broader Persian quality or the performance of the API adapter. Qwen 3.8 27B was absent from the Playground model selector. Cloudflare documents function calling and zero data retention for all three candidate models. [Observed responses](../evidence/hosted_persian_playground.json) · [Qwen 3.8 27B](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/) · [GPT-OSS 20B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) · [GPT-OSS 120B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/)

In a separate Persian source check, GPT-OSS 20B with the Developer Docs source enabled returned 10,000 daily neurons, the 00:00 UTC reset and 40 hypothetical requests at 250 neurons each. Playground displayed a link to the pricing page under Citations. GPT-OSS 120B with retrieval disabled reported 100,000 neurons and 400 requests. When both models had the Developer Docs source enabled, both returned the correct counts on the follow-up. [Observed responses](../evidence/hosted_persian_playground.json) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

The Edge extension opened Cloudflare Compare and could not attach its debugger to the tab. The public benchmark used the in-app browser. The earlier Worker deployment credential returned HTTP 401 at the Cloudflare AI API. A temporary account-scoped Workers AI Read credential subsequently ran the eight frozen prompts separately against each model.

| Model | Completed | Exact matches | Median completed response |
|---|---:|---:|---:|
| Qwen 3.8 27B | 7/8 | 6/8 | 3.26 s |
| GPT-OSS 20B | 8/8 | 7/8 | 2.90 s |
| GPT-OSS 120B | 8/8 | 8/8 | 3.98 s |

Qwen and GPT-OSS 20B both calculated the cross-rate correctly and included the unit in a number-only case. The Qwen quoted-text case returned no completed answer. Completion time is client-observed wall time and excludes failed requests. [Per-case API results](../evidence/hosted_persian_api.json)

With an approved Workers AI inference credential on an independently verified Free account, set `IRAN_EKAI_WORKERS_AI_PUBLIC_FREE_ONLY=confirmed`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` in the process environment. Run this command for each candidate with a separate output filename. It sends only the frozen synthetic benchmark prompts.

```powershell
python -B scripts/benchmark_models.py --provider workers-ai --model '@cf/qwen/qwen3.8-27b' --out qwen-workers-ai-benchmark.json
```

The isolated Worker used live Qwen inference to select `inflation` and `calculator`, preserved the SCI citation and calculated 100,000 tomans from a synthetic 125,000 toman balance at 25% assumed inflation. A fresh runtime recovered the prior conversation from SQLite. The model returned the original synthetic code, which the follow-up omitted. Three model calls used about 500 Cloudflare neurons. A separate Qwen attempt encountered temporary provider capacity error 3040 and used the rule-based fallback. [Live evidence](../evidence/worker_live_verification.json)

Qwen 3.8 27B is the production chat model. Its live tool run preserved the Solar Hijri period and distinguished monthly, year-on-year and twelve-month inflation. GPT-OSS 120B scored higher on exact answers and successfully compared Mehr and IRNA news leads. An earlier GPT-OSS CPI synthesis invented a calendar conversion. The Worker uses it for preliminary research with source-supplied dates. Both production paths completed owner-session tests through the native binding. [Isolated evidence](../evidence/worker_live_verification.json) · [Production evidence](../evidence/hosted_intelligence_release.json)
