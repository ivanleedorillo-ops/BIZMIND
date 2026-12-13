# AI configuration

Platform administrators open **AI configuration** at `/admin/ai/providers` and confirm their password. Use an existing verified account. An authorized operator can grant or revoke platform administration from the application host:

```powershell
php artisan platform:role <user-id> grant
php artisan platform:role <user-id> revoke
```

The platform role grants access to provider settings. Tenant analysis, reports and events still require business membership. Running the connection diagnostic also requires owner membership in the approved synthetic business.

## Provider and credential settings

- Mode A supports the local mock and OpenAI. A workflow pins its provider, model, credential version, output limit, timeout, retry limit and pricing version when it starts. A02–A05 use the pinned provider. A01 prepares evidence locally.
- The OpenAI catalog supports GPT-6 Luna and the dated GPT-4.1 mini model. The UI only offers reasoning settings supported by the selected model. [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) · [GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini)
- Key creation, rotation and revocation require configured two-factor authentication, recent password confirmation and HTTPS. Isolated local and test sessions can use loopback HTTP for synthetic keys. Store real keys only in the secure configuration form. Laravel encrypts keys with the application key, and the UI only receives the last four characters and the rotation timestamp. [Laravel encrypted attributes](https://laravel.com/docs/13.x/eloquent-mutators#encrypted-casting)
- Rotation invalidates the old key for queued requests. Disabling OpenAI or revoking a key blocks further requests that use it. Mock runs and saved reports remain available. Protect the application key and database backups separately.

## Live smoke test

Live access is disabled by default and requires separate owner approval for the synthetic business, projected spend and provider. On the authorized deployment, set `BIZMIND_OPENAI_LIVE_ENABLED`, `BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID` and positive hard ceilings for the run and business and platform UTC daily and monthly windows. Restart workers after deployment configuration changes. The limits shown in the UI are the lower of the configured provider and deployment ceilings.

After storing an approved OpenAI credential in the secure interface, run **Connection diagnostic** from the configuration page. The diagnostic queues one model task with a fixed request containing no business evidence. A separate OpenAI analysis validates the full pipeline with sales imported from the packaged synthetic fixtures. Live analysis admission checks the source hashes against those fixtures. The audit trail, task activity and usage ledger are the acceptance evidence. Live validation remains pending.

## Request and usage accounting

OpenAI requests use the fixed Responses API endpoints. The adapter reserves estimated usage first, checks the exact request with the token-count endpoint, and rejects generation when the input exceeds 4,000 tokens. Generation uses an output cap, disables stored response retrieval, and requests strict JSON Schema output. The application validates the result against the workflow schema and evidence IDs before publishing. [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) · [Token counting](https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

Billing estimates use the pinned rate, rounded up to integer micro-USD. The estimate uses a conservative input rate without cache discounts and the response's total output count, which includes reasoning tokens. Compare estimates and unknown attempts with provider billing before treating them as invoiced amounts. Ambiguous failures and interrupted live attempts keep their reservation, and a known rate-limit rejection can retry once if configured. The configuration page shows aggregate estimated costs and normalized error categories without exposing tenant data.
