# M5 — Billing and payment operations

## Implemented

- Defines the plan catalogue, tenant subscription history, payment ledger and idempotent provider-webhook inbox.
- Seeds Commerce at 1,990 MZN/month and Growth at 3,490 MZN/month as initial reference prices. These remain commercial assumptions, not an approved live offer contract.
- Stores MZN amounts in minor units (1 MZN = 100 centavos); API/UI amounts must be converted at the boundary.
- Enables RLS and removes direct browser-role table grants. Billing mutations go through authenticated server handlers.
- Provides the merchant payment-submission flow at `/painel/faturacao`: active plan selection, manual M-Pesa/e-Mola/bank-transfer selection, private proof upload (PDF/JPG/PNG/WEBP, maximum 10 MB), idempotency key and clear pending-review feedback.
- Captures the requested plan and billing interval separately from the current subscription; selecting a plan does not change an active subscription until a manual payment is confirmed.
- Provides the Super Admin page at `/admin/mpesa` for M-Pesa Open API environment, service-provider code, allowlisted gateway host, Origin, API Key and public key. Credentials are stored in Supabase Vault and configuration reads do not return secret values.
- Provides a server-side connection test that attempts to obtain an M-Pesa session without initiating a payment.
- Provides the Super Admin payment-review page at `/admin/billing`, protected listing, confirm/reject actions and 60-second signed URLs for private proof files.
- Provides merchant billing/history UI at `/painel/faturacao` and tenant-scoped payment/subscription history, including the requested plan on each payment.
- Restricts gateway hosts to `api.sandbox.vm.co.mz` and `api.vm.co.mz`; environment and host must match.
- Adds audit events for payment-review decisions and M-Pesa configuration changes. Audit metadata records whether credentials were rotated, never the credential values.

## Security and financial invariants

1. Never activate or extend a subscription from a client-supplied amount, screenshot or redirect query parameter.
2. Online payments may only be confirmed after provider authentication and server-side transaction reconciliation.
3. Webhook idempotency uses unique `(provider, provider_event_id)`; payment submission is idempotent through a unique `idempotency_key`.
4. Provider references are unique per provider when present.
5. A payment's optional subscription must belong to the same tenant.
6. Do not store raw webhook payloads or provider secrets in the webhook inbox. Store a SHA-256 digest and minimal processing state.
7. Manual proof files stay private; `proof_storage_path` is a private storage key, never a public URL.
8. A live payment is not successful merely because a client was redirected or submitted a receipt. Manual payments require platform-admin review.
9. Do not configure production credentials or activate real charging until the provider account, API permissions, session flow, callback/reconciliation contract and approved endpoint have been verified.

## Verification status

| Area | Status | Evidence / limitation |
|---|---|---|
| Billing schema, RLS and grants | Implemented | Live migration applied; direct browser-role grants revoked |
| Manual payment submission and review | Implemented; automated checks passed | [latest M5 workflow](https://github.com/al-alanga/taketake/actions/runs/46177459933); a real manual-payment transaction is still required |
| Private proof handling | Implemented | Live storage bucket verified private with a 10 MiB limit and PDF/JPG/PNG/WEBP MIME allowlist; access uses signed upload/download links |
| Requested plan and subscription lifecycle | Implemented | Automated regression tests, live migration, and rolled-back database-path checks; first-time subscription creation and activation occur only after confirmation |
| M-Pesa Super Admin configuration | Implemented | Vault-backed secrets; host allowlist and environment checks |
| Audit trail | Implemented | Automated tests assert secret values are not audit metadata |
| Automated M5 checks | Passed | [latest M5 workflow](https://github.com/al-alanga/taketake/actions/runs/46177459933): regression/M5 tests, ESLint, TypeScript and production build passed |
| M4 automated and authenticated multi-tenant checks | Passed | [latest M4 workflow](https://github.com/al-alanga/taketake/actions/runs/46177459872): regression, authenticated integration, ESLint, TypeScript and production build passed |
| Live M-Pesa authentication | Pending | Requires valid sandbox credentials for the assigned Vodacom account |
| Online payment initiation/callback | Intentionally gated | Must follow the provider's verified API and callback contract; do not guess protocol details |
| Real sandbox end-to-end payment | Pending | Requires provider access and successful reconciliation |
| Production deployment | Pending | Wait for Vercel daily deployment quota; deploy only with a `[MILESTONE]` release |

## Remaining work before M5 closure

1. Enter valid sandbox credentials in the Super Admin page and verify the live session test against the assigned Vodacom account.
2. Confirm the exact session and C2B request/response contract, callback authenticity and transaction-status reconciliation with official provider documentation/account.
3. Only then implement idempotent online-payment initiation and callback processing, including signature/authentication verification, replay handling and reconciliation.
4. Run an end-to-end sandbox transaction and verify the payment ledger, audit trail and subscription state transition.
5. Run a real manual-payment E2E in a controlled test tenant, including proof upload, platform-admin review and the resulting subscription state.
6. Re-run the full M5 checks and create one `[MILESTONE]` deployment when Vercel quota permits.

## Latest progress note (2026-11-28)

- Commit `94068d5a7970bb2ea5aaeae90f793e3e6b45a966` passed the M5 workflow: regression/M5 tests, ESLint, TypeScript and production build.
- The M4 technical workflow also passed on the same commit, including authenticated multi-tenant integration checks.
- Applied migration `20261128210000_m5_no_subscription_before_payment_confirmation` to live Supabase.
- A transactional database-path check exercised idempotent retry, rejected first payment without subscription creation, and confirmed first payment activating the requested plan. The test deliberately raised a sentinel exception inside a nested transaction so all fixture writes were rolled back; live counts remain zero for subscriptions, payments and billing audit events.
- The above does not substitute for authenticated browser/API E2E or a live M-Pesa sandbox transaction.

## Validation notes

- Automated tests cover schema contracts, billing submission/review guards, private proof access, Super Admin access to M-Pesa configuration, connection-test contracts, requested-plan display and audit safeguards.
- The M5 CI workflow runs regression tests, ESLint, TypeScript and production build.
- M4's authenticated multi-tenant integration has passed in the latest workflow; this confirms the tested isolation path, not every possible production scenario.
- Successful tests/builds do not prove that the external M-Pesa API works with real credentials. Live session authentication and a sandbox payment remain outstanding.
