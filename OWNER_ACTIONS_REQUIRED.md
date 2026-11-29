# Owner actions for the next phase

The project repository is private. The owner approved the Cloudflare account signed in to Edge for the read-only pilot. Workers Free and Zero Trust Free are active. The Wrangler CLI has no authenticated session. For the pilot, authorize a temporary Workers edit grant or provide a project-only deployment credential through approved storage. Complete any provider sign-in verification in the owner-controlled browser. Keep initial credentials and recovery material in secure storage. The exact continuation is in [next actions](NEXT_ACTIONS.md) and [secure account handover](docs/SECURE_HANDOVER.md).

Phase 0 can run with no account. No account, billing plan, public repository or production deployment was created. Operational and geographic eligibility remains pending.

| Action | Need | Prerequisites and official route |
|---|---|---|
| Select repository owner/organization and project license, enable branch protections | Required before public GitHub release | Existing approved GitHub identity or https://github.com/signup. 2FA, recovery and private control of secrets. Review LICENSE_NOTES.md and check available protection settings for the public repo. |
| Confirm the actual deployment operator and user access regions | Required before a hosted test | Compare provider's current eligibility, trade controls, applicant location and intended regions. Obtain provider/authorized legal determination when unclear. Test origin and client connectivity independently. |
| Approve first eligible Free hosting account and pilot limits | Required for laptop-off test | Cloudflare candidate https://dash.cloudflare.com/sign-up. Verify email, Workers Free and D1 availability under applicable terms, absence of billable commitments, zero-cost stop controls and backup portability. Consider an eligible fallback if any gate fails. |
| Dedicated Gmail for separation | Optional | https://accounts.google.com/signup. Owner-authorized Edge provisioning later if useful. Verification varies by account. Owner completes any CAPTCHA, identity and phone requirements. Supply the initial credential privately through approved secret handling. |
| Select auth and private inference provider | Optional until private app | Cloudflare Access documentation https://developers.cloudflare.com/cloudflare-one/access-controls/ or Supabase https://supabase.com/dashboard/sign-up after eligible provider and security review. Use least-privilege identities and enable scoped access. |
| Authorized inference and model downloads | Optional and independent of ingestion | https://huggingface.co/join for gated weights if applicable. https://aistudio.google.com/ or https://console.groq.com/ for eligible experiments. Check published regions and free quotas. No payment activation or owner data exchange during a public-text evaluation. |
| Expand source permissions and priority | Required for domestic coverage | Approve focused feeds, confirm publication/automation terms, and validate network access from actual runtime. Keep denied sources disabled. |
| Agree private use, advisory jurisdiction, uptime and outputs | Required before private user launch | Set realistic acceptance volume, regions, recovery and forecast evidence thresholds. Verify applicable advisory rules for intended deployment before personalization or public launch. |

Public WDI module and test suite require only Python and the optional test libraries. Keep owner credentials outside the repository, archive, Issues, PRs and chat handoffs.
