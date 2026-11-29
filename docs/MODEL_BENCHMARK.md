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
