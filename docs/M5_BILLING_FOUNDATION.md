# M5 — Billing and payment operations

## Implemented

- Defines plan catalogue, tenant subscription history, a payment ledger and an idempotent provider-webhook inbox.
- Seeds Commerce at 1,990 MZN/month and Growth at 3,490 MZN/month as initial reference prices. These remain commercial assumptions, not a live offer contract.
- Uses MZN minor units in storage (1 MZN = 100 centavos); API/UI amounts must be converted at the boundary.
- Enables RLS and removes direct browser-role table grants. Billing mutations go through authenticated server handlers.
- Supports manual M-Pesa/e-Mola/bank-transfer submission with private proof storage, idempotency, and platform-admin review.
- Provides a Super Admin page at `/admin/mpesa` for the M-Pesa Open API environment, service-provider code, official gateway host, Origin header, API Key and public key. Credentials are stored in Supabase Vault and are not returned by configuration reads.
- Provides a server-side connection test that attempts to obtain a M-Pesa session without initiating a payment.
- Provides a Super Admin payment-review page at `/admin/billing`, a protected list API, confirm/reject actions, and 60-second signed URLs for private proof files.
- Restricts M-Pesa gateway hosts to `api.sandbox.vm.co.mz` and `api.vm.co.mz`; sandbox/production environment must match the selected host.

## Invariants

1. Never activate or extend a subscription from a client-supplied amount, screenshot, or redirect query parameter.
2. Online payments are confirmed only after provider authentication and server-side transaction reconciliation.
3. Webhook idempotency is enforced by unique `(provider, provider_event_id)`; payment creation is idempotent through a unique `idempotency_key`.
4. Provider references are unique per provider when present.
5. A payment's optional subscription must belong to the same tenant.
6. Do not store raw webhook payloads or provider secrets in the webhook inbox. Store a SHA-256 digest and minimal processing state.
7. Manual payment proof files must be stored privately; `proof_storage_path` is a private storage key, never a public URL.
8. A live payment must not be considered successful until the operator confirms the transaction. The connection test does not create a payment.
9. Do not configure production credentials or activate real charging until the provider account, API permissions, session flow, callback/reconciliation contract and operator-approved endpoint are verified.

## Remaining work before M5 closure

1. Enter real sandbox credentials in the Super Admin page and verify the live session test against the assigned Vodacom account.
2. Verify the exact session and C2B request/response contract, callback authenticity and transaction-status reconciliation with the provider documentation/account.
3. Implement idempotent online-payment initiation and provider callback handling only after those requirements are verified.
4. Add audit events for manual review decisions and payment-configuration changes.
5. Add subscription/payment history to the merchant workspace and complete end-to-end tests with a real sandbox transaction.
6. Run the full M5 checks and make one `[MILESTONE]` deployment when the Vercel quota permits.

## Validation notes

- Automated tests cover the schema contracts, billing submission/review guards, private proof access, Super Admin access to M-Pesa configuration, and the connection-test contract.
- CI for M5 runs regression tests, ESLint, TypeScript and production build independently from the M4 live integration workflow.
- The M4 live integration workflow is currently failing at the authenticated integration stage; it remains an open issue and must not be treated as passed.
- A successful static build/test does not prove that the external M-Pesa API works with real credentials. The live connection test and sandbox payment remain outstanding.
