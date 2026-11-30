# Resource usage

The released Worker reported 777.21 KiB uncompressed and 260.51 KiB gzip. The portable model file was 49361 bytes. The offline Node benchmark used 92.9 MiB peak process RSS, 266 ms user CPU and 78 ms system CPU. The optional Python challenger benchmark took 11.81 seconds. Its compiled dependencies run outside the Worker.

A successful day issues up to 15 records across three targets. Each issue has a separate transient pending index. Scoring appends outcome and evaluation records and removes pending indexes. One successful history fetch per target per UTC day is sufficient for normal operation. Unavailable sources retry on subsequent eligible slots; manual refresh shares a ten-minute cooldown. Existing cron expressions and Durable Object namespaces were verified after deployment.

The account had a previously verified Workers Free configuration. No new vendor account, paid inference endpoint, or hosted training machine was provisioned. Daily quantitative predictions consume no LLM calls. The optional GitHub job runs for up to four minutes, with its repository-level free-runner gate. Runtime billing, long-term storage growth, monthly account quota headroom, tail CPU and multi-month uptime require continued observation. See [deployment receipt](evidence/prediction-release.json).
