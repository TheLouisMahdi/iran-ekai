# Security and private access

Keep the repository and all deployable URLs private under D-023. Keep financial data, credentials and local database files out of Git and release archives. Report a suspected issue privately to the repository owner with a sanitized reproduction and the relevant commit.

The owner calculator requires a distinct generated token, denies non-TLS transport outside the explicit loopback development mode, limits repeated authentication failures, requires bounded JSON and a custom header, and returns no-store responses. It processes each scenario in memory. Shared network access requires a verified TLS and identity gateway, trusted proxy configuration, durable rate limiting, credential revocation and independent access testing. [Threat model](THREAT_MODEL.md) · [Secure handover](docs/SECURE_HANDOVER.md)

Ingestion uses fixed public routes, timeouts and byte budgets. Remote content is parsed to data. LLM providers receive no executable tools. The hosted inference adapter is available for deliberately public benchmark content after Free eligibility is verified. Treat its responses as untrusted.

The archive Worker requires the configured application audience and exact owner email from Cloudflare's runtime Access context before serving any route, including health and static assets. Missing configuration, identity lookup failure and mismatched identities receive a no-store 403. Request headers alone grant no access. The checked-in configuration disables `workers.dev` and preview URLs. [Cloudflare Workers Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)

The dependency scan checks PyPI advisories for the installed functional extras. Refresh the scan after dependency changes and before deployment. Review workflow permissions and source rights before any change to visibility.
