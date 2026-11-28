-- M5 performance hardening: cover foreign keys used by payment review and subscription joins.
begin;

create index if not exists billing_payments_requested_plan_code_idx
  on public.billing_payments (requested_plan_code);
create index if not exists billing_payments_reviewed_by_idx
  on public.billing_payments (reviewed_by);
create index if not exists billing_payments_submitted_by_idx
  on public.billing_payments (submitted_by);
create index if not exists billing_payments_tenant_subscription_fk_idx
  on public.billing_payments (tenant_id, subscription_id);
create index if not exists mpesa_configuration_updated_by_idx
  on public.mpesa_configuration (updated_by);
create index if not exists tenant_subscriptions_plan_code_idx
  on public.tenant_subscriptions (plan_code);

commit;
