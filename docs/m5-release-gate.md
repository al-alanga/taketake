# Tekateka M5 release gate — staging only

M5 is not releasable until the automated checks and provider-dependent acceptance tests below pass. The default CI suite uses placeholders and does **not** prove authenticated billing or a real M-Pesa connection.

## Safety boundary

- Use a dedicated, disposable **non-production** Supabase project and a staging app build.
- Never point this workflow at `actxchdqfecwxmpsdkao` or the production app.
- The workflow refuses the known production Supabase project and requires the manual dispatch input `DISPOSABLE`.
- Do not use real customer data or real payments. The integration test creates a billing record and confirms it, so use dedicated test tenants only.
- No Vercel deployment is performed by this workflow. Deployment remains gated by an explicit `[MILESTONE]` commit.

## Staging fixtures

Prepare a dedicated Supabase project with the repository migrations applied. Create two test tenants with independent owner users:

- Tenant A + owner A (used to upload a synthetic PDF and submit one test billing request).
- Tenant B + owner B (used to prove that tenant A's payment is not visible and that a non-admin cannot review it).
- A platform-admin test user, registered in `public.platform_admins`.
- Active subscription plan `commerce` (or set `M5_PLAN_CODE` in the workflow).
- Private Storage bucket `billing-proofs` with the migration's allowed MIME types and size limit.
- The guarded workflow configures M-Pesa **Sandbox** in the staging project through the authenticated Super Admin API, using the real test API key, public key, service-provider code and Origin from GitHub Actions secrets. Do not enter production credentials.

The workflow logs in through Supabase Auth and runs the current `main` build on the GitHub runner. It tests cross-tenant upload denial, real signed proof upload, payment submission, idempotent retry, payment-history isolation, non-admin review denial, Super Admin confirmation, subscription activation and the M-Pesa session-connection check. It must never use production credentials.

## Required GitHub Actions secrets

Add these as repository or environment secrets, using only the disposable staging project:

- `M5_SUPABASE_URL`
- `M5_SUPABASE_ANON_KEY`
- `M5_SERVICE_ROLE_KEY` — server-side only, never a `NEXT_PUBLIC_` variable
- `M5_TENANT_A_ID`
- `M5_OWNER_A_EMAIL`, `M5_OWNER_A_PASSWORD`
- `M5_TENANT_B_ID`
- `M5_OWNER_B_EMAIL`, `M5_OWNER_B_PASSWORD`
- `M5_PLATFORM_ADMIN_EMAIL`, `M5_PLATFORM_ADMIN_PASSWORD`
- `M5_MPESA_API_KEY` (o workflow também aceita o secret já existente `MPESA_API_KEY`)
- `M5_MPESA_PUBLIC_KEY` (ou `MPESA_PUBLIC_KEY`)
- `M5_MPESA_SERVICE_PROVIDER_CODE` (ou `MPESA_MERCHANT_CODE`, se esse valor for o código de prestador válido para a conta Sandbox)
- `M5_MPESA_API_ORIGIN` — obrigatório e separado; usar apenas o Origin Sandbox aprovado para a aplicação, sem reutilizar automaticamente outros secrets de Origin.

Then run **M5 release gate (disposable integration only)** with the input `confirm_disposable_environment=DISPOSABLE`. A missing secret or unconfigured Sandbox credential must fail the gate; do not substitute fake credentials.

## Tekateka C2B implementation reference

See [Tekateka M-Pesa C2B Sandbox integration](./TEKATEKA_MPESA_C2B.md) for the supplied C2B endpoint, example payload, environment boundaries and outstanding provider contract checks.

## Remaining provider acceptance gate

The current repository has a safe M-Pesa `getSession` connection test, but no provider callback/async response route that verifies and reconciles an M-Pesa transaction. The official [Vodacom M-Pesa Developer Portal](https://developer.mpesa.vm.co.mz/documentation) says asynchronous responses require registering a secure HTTPS response URL in the provider account; the detailed API request/response contracts are behind portal login. Do not invent callback field names or treat an unauthenticated callback as proof of payment.

To finish this last gate, obtain the account-specific C2B/API package and callback/async response contract from Vodacom, then implement and test the authenticated/verified callback reconciliation, duplicate-event idempotency and transaction-status verification. Until that succeeds in Sandbox, M5 must remain open and no release/deployment may be promoted.
