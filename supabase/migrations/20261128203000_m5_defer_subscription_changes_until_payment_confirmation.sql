-- M5 hardening: never mutate an active subscription until its payment is confirmed.
begin;

alter table public.billing_payments
  add column if not exists requested_plan_code text references public.subscription_plans(code) on delete restrict,
  add column if not exists requested_interval_months smallint check (requested_interval_months in (1, 12));

update public.billing_payments p
set requested_plan_code = s.plan_code,
    requested_interval_months = s.billing_interval_months
from public.tenant_subscriptions s
where p.subscription_id = s.id
  and p.tenant_id = s.tenant_id
  and (p.requested_plan_code is null or p.requested_interval_months is null);

create or replace function public.submit_billing_payment(
  p_tenant_id uuid, p_plan_code text, p_method public.billing_payment_method,
  p_idempotency_key text, p_proof_storage_path text, p_submitted_by uuid
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_plan public.subscription_plans%rowtype;
  v_subscription public.tenant_subscriptions%rowtype;
  v_payment_id uuid;
  v_existing_tenant uuid;
  v_provider text;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_tenant_id is null or p_plan_code is null or p_idempotency_key is null
    or length(p_idempotency_key) not between 12 and 200 then raise exception 'invalid_billing_request' using errcode = '22023'; end if;
  if p_method not in ('mpesa_manual', 'emola_manual', 'bank_transfer') then raise exception 'unsupported_manual_method' using errcode = '22023'; end if;
  if p_proof_storage_path is null or length(p_proof_storage_path) > 500
    or p_proof_storage_path not like p_tenant_id::text || '/%' or p_submitted_by is null then raise exception 'private_proof_required' using errcode = '22023'; end if;

  select id, tenant_id into v_payment_id, v_existing_tenant
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id then raise exception 'idempotency_key_conflict' using errcode = '23505'; end if;
    return v_payment_id;
  end if;

  -- Serialize new subscription/payment submissions per tenant to avoid parallel trial subscriptions.
  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text, 0));
  select id, tenant_id into v_payment_id, v_existing_tenant
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id then raise exception 'idempotency_key_conflict' using errcode = '23505'; end if;
    return v_payment_id;
  end if;

  select * into v_plan from public.subscription_plans where code = p_plan_code and is_active = true for share;
  if not found then raise exception 'plan_unavailable' using errcode = 'P0002'; end if;
  select * into v_subscription from public.tenant_subscriptions
    where tenant_id = p_tenant_id and status in ('trialing', 'active', 'past_due')
    order by case status when 'active' then 1 when 'past_due' then 2 else 3 end, created_at desc
    limit 1 for update;
  v_provider := case p_method when 'mpesa_manual' then 'mpesa' when 'emola_manual' then 'emola' else 'bank_transfer' end;

  if not found then
    insert into public.tenant_subscriptions (tenant_id, plan_code, status, billing_interval_months, provider)
    values (p_tenant_id, v_plan.code, 'trialing', v_plan.interval_months, v_provider)
    returning * into v_subscription;
  end if;

  insert into public.billing_payments
    (tenant_id, subscription_id, amount_minor, currency, method, status, provider, idempotency_key,
     proof_storage_path, submitted_by, requested_plan_code, requested_interval_months)
  values
    (p_tenant_id, v_subscription.id, v_plan.amount_minor, v_plan.currency, p_method, 'submitted', v_provider,
     p_idempotency_key, p_proof_storage_path, p_submitted_by, v_plan.code, v_plan.interval_months)
  on conflict (idempotency_key) do nothing returning id into v_payment_id;

  if v_payment_id is null then
    select id, tenant_id into v_payment_id, v_existing_tenant
      from public.billing_payments where idempotency_key = p_idempotency_key;
    if v_existing_tenant <> p_tenant_id then raise exception 'idempotency_key_conflict' using errcode = '23505'; end if;
  end if;
  return v_payment_id;
end;
$$;

create or replace function public.review_billing_payment(
  p_payment_id uuid, p_decision public.billing_payment_status,
  p_failure_code text default null, p_reviewed_by uuid default null
) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_payment public.billing_payments%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_decision not in ('confirmed', 'rejected') or p_reviewed_by is null then
    raise exception 'invalid_review_decision' using errcode = '22023';
  end if;
  select * into v_payment from public.billing_payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if v_payment.status <> 'submitted' then raise exception 'payment_not_reviewable' using errcode = '55000'; end if;

  update public.billing_payments set status = p_decision, reviewed_by = p_reviewed_by, reviewed_at = now(),
    failure_code = case when p_decision = 'rejected' then left(coalesce(p_failure_code, 'manual_review_rejected'), 80) else null end,
    updated_at = now() where id = v_payment.id;

  if p_decision = 'confirmed' and v_payment.subscription_id is not null then
    -- A successful payment changes the selected plan only now; any previous active subscription is ended atomically.
    update public.tenant_subscriptions set status = 'expired', updated_at = now()
      where tenant_id = v_payment.tenant_id and id <> v_payment.subscription_id and status = 'active';
    update public.tenant_subscriptions set
      plan_code = coalesce(v_payment.requested_plan_code, plan_code),
      billing_interval_months = coalesce(v_payment.requested_interval_months, billing_interval_months),
      provider = coalesce(v_payment.provider, provider),
      status = 'active', current_period_start = now(),
      current_period_end = now() + make_interval(months => coalesce(v_payment.requested_interval_months, billing_interval_months)),
      trial_ends_at = null, updated_at = now()
      where id = v_payment.subscription_id and tenant_id = v_payment.tenant_id;
  end if;

  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (v_payment.tenant_id, p_reviewed_by, 'billing.payment_reviewed', 'billing_payment', v_payment.id::text,
    jsonb_build_object('from', v_payment.status::text, 'to', p_decision::text, 'method', v_payment.method::text,
      'amount_minor', v_payment.amount_minor, 'currency', v_payment.currency,
      'subscription_id', v_payment.subscription_id, 'requested_plan_code', v_payment.requested_plan_code,
      'failure_code', case when p_decision = 'rejected' then left(coalesce(p_failure_code, 'manual_review_rejected'),80) else null end));
  return true;
end;
$$;

revoke all on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) from public, anon, authenticated;
revoke all on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) to service_role;
grant execute on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) to service_role;
commit;
