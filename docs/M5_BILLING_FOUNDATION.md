# M5 — Billing foundation

## Scope in this increment

- Defines plan catalogue, tenant subscription history, a payment ledger and an idempotent provider-webhook inbox.
- Seeds Commerce at 1,990 MZN/month and Growth at 3,490 MZN/month as initial reference prices. These remain commercial assumptions, not a live offer contract.
- Uses MZN minor units in storage (1 MZN = 100 centavos); API/UI amounts must be converted at the boundary.
- Enables RLS and removes direct browser-role table grants. Billing mutations must go through authenticated server handlers.
- Supports online M-Pesa and manual M-Pesa/e-Mola/bank-transfer reconciliation without treating a submitted receipt as proof of payment.

## Invariants

1. Never activate or extend a subscription from a client-supplied amount, screenshot, or redirect query parameter.
2. Online payments are confirmed only after provider signature/authentication and server-side transaction reconciliation.
3. Webhook idempotency is enforced by unique `(provider, provider_event_id)`; payment creation is idempotent through a unique `idempotency_key`.
4. Provider references are unique per provider when present.
5. A payment's optional subscription must belong to the same tenant.
6. Do not store raw webhook payloads or provider secrets in the webhook inbox. Store a SHA-256 digest and minimal processing state.
7. Manual payment proof files must be stored privately; `proof_storage_path` is a private storage key, never a public URL.
8. No live charging, recurring debit, proof upload, or automatic subscription activation is claimed by this schema alone.

## Next implementation steps

1. Add server-only billing service and admin review endpoints using a server-side service-role client after verifying the acting user's role.
2. Add private Storage bucket and upload flow with size/type validation and signed, short-lived review URLs.
3. Implement manual payment review (confirm/reject) with audit logging and tenant/plan period updates in one transaction.
4. Integrate official M-Pesa API only after credentials, callback signature rules and reconciliation requirements are available; never simulate successful payment.
5. Add tests for duplicate webhooks, provider reference collisions, cross-tenant subscription links, manual proof requirements and state transitions.
6. Add subscription/payment history to Platform Admin and merchant workspace, then run full checks and a single `[MILESTONE]` deployment when quota permits.

## Status

Schema foundation only. This does not constitute a live payment integration or production validation.
