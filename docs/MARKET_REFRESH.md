# Private market quotes

The market panel checks the world gold reference once a minute and Iranian market estimates once every ten minutes. The domestic batch includes USD, EUR, AED, GBP, TRY, CNY, USDT, gram gold, a melted-gold mesghal and selected coins. Local figures use the provider’s original toman denomination. XAU uses USD per troy ounce. Each row shows the publisher’s timestamp in Tehran time, and the owner-only JSON also reports the capture clock, method and freshness.

Domestic rates come from [NerkhAra’s documented batch API](https://nerkhara.com/en/api/), which asks for attribution and timestamps. Its methodology includes estimated, derived and volume-weighted rates. The separate [Gold API spot reference](https://gold-api.com/faqs) is free, requires no key and asks clients to cache quotes for at least 30 seconds. Each figure is a provider reference with unknown trading availability.

Cloudflare Workers Cron updates a SQLite-backed Durable Object. It preserves the latest validated quote for each instrument when an upstream request fails or publishes an older timestamp. Domestic quotes age out after 25 minutes and the world gold reference after four minutes. The private HTML dashboard polls its own JSON route once a minute while open. Authentication gates also cover that JSON and the refresh script.

The schedule uses two of the published Free cron slots. Normal polling is at most 1,440 spot requests, 144 domestic batch requests and 1,440 state writes per day. The two networks are fetched concurrently where both are due. With an eight-second deadline, market-job waiting would contribute at most about 1,440 GB-seconds/day at a 128 MiB allocation before reads and processing. Quotas are shared across the owner account. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)

The authenticated endpoint is `/markets.json`. To suspend market polling, remove only `* * * * *` from the production schedule and retain the independent official CPI trigger. Preserve the two owner Access bindings and disabled previews when deploying.

The first observed domestic capture accepted 14 rates at `18:22:55Z` on 2026-11-29. The spot reference succeeded on consecutive Cron runs, and its timestamp advanced on the Persian dashboard without a browser reload. The owner session verified 15 fresh rates and both languages. Anonymous requests to the dashboard, data and script were gated. [Live verification](../evidence/hosted_market_refresh.json)
