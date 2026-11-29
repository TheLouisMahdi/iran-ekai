# Secure account and owner access handover

The private repository uses the authenticated GitHub CLI session and Windows Credential Manager. Maintain operational account identifiers, second factors and recovery information in the owner's password manager. Keep each service credential independent.

For the local calculator, create a separate URL-safe token of at least 32 characters in the password manager. Set `IRAN_EKAI_OWNER_TOKEN` for the current PowerShell process through a masked prompt before starting the loopback server. Open `/owner` and use `owner` as the username. Close the local process after testing. Restart with a fresh token to rotate. A hosted version requires a separately verified identity gateway.

```powershell
$env:IRAN_EKAI_OWNER_TOKEN = Read-Host -Prompt 'Local owner token' -MaskInput
```

For a private hosted pilot, sign in to the intended project Cloudflare account in Edge. Verify region, service eligibility and the Free plan from the actual owner context. Complete any account acceptance, second factor, CAPTCHA or recovery step yourself. For the archive pilot use an expiring Individual Workers Editor token scoped only to the archive Worker. Transfer it by a masked prompt to owner-only encrypted storage and revoke it after verifying the deployment. Keep preview URLs disabled and verify the owner-only policy before uploading code. [Cloudflare dashboard](https://dash.cloudflare.com/) · [Account setup](https://developers.cloudflare.com/fundamentals/account-and-billing/account-setup/create-account/)

Rotate any shared initial password directly at the provider and choose unique credentials per account. Revoke unnecessary sessions and tokens in GitHub, Google and Cloudflare. Store fresh credentials only in the password manager or approved secret store.
