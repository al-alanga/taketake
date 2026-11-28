-- M5 hardening: a rejected first payment must not create a trial subscription.
begin;

create or replace function public.submit_billing_payment(
  p_tenant_id uuid, p_plan_code text, p_method public.billing_payment_method,
  p_idempotency_key text, p_proof_storage_path text, p_submitted_by uuid
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_plan public.subscription_plans%rowtype;
  v_subscription public.tenant_subscriptions%rowtype;
  v_payment_id uuid;
  v_existing_tenant uuid;
  v_existing_plan text;
  v_existing_method public.billing_payment_method;
  v_provider text;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_tenant_id is null or p_plan_code is null or p_idempotency_key is null
    or length(p_idempotency_key) not between 12 and 200 then raise exception 'invalid_billing_request' using errcode = '22023'; end if;
  if p_method not in ('mpesa_manual', 'emola_manual', 'bank_transfer') then raise exception 'unsupported_manual_method' using errcode = '22023'; end if;
  if p_proof_storage_path is null or length(p_proof_storage_path) > 500
    or p_proof_storage_path not like p_tenant_id::text || '/%' or p_submitted_by is null then raise exception 'private_proof_required' using errcode = '22023'; end if;

  select id, tenant_id, requested_plan_code, method into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return v_payment_id;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text, 0));
  select id, tenant_id into v_payment_id, v_existing_tenant
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return v_payment_id;
  end if;

  select * into v_plan from public.subscription_plans where code = p_plan_code and is_active = true for share;
  if not found then raise exception 'plan_unavailable' using errcode = 'P0002'; end if;
  select * into v_subscription from public.tenant_subscriptions
    where tenant_id = p_tenant_id and status in ('trialing', 'active', 'past_due')
    order by case status when 'active' then 1 when 'past_due' then 2 else 3 end, created_at desc
    limit 1 for update;
  v_provider := case p_method when 'mpesa_manual' then 'mpesa' when 'emola_manual' then 'emola' else 'bank_transfer' end;

  -- Keep subscription_id NULL for a tenant with no existing subscription. Confirmation creates it.
  insert into public.billing_payments
    (tenant_id, subscription_id, amount_minor, currency, method, status, provider, idempotency_key,
     proof_storage_path, submitted_by, requested_plan_code, requested_interval_months)
  values
    (p_tenant_id, v_subscription.id, v_plan.amount_minor, v_plan.currency, p_method, 'submitted', v_provider,
     p_idempotency_key, p_proof_storage_path, p_submitted_by, v_plan.code, v_plan.interval_months)
  on conflict (idempotency_key) do nothing returning id into v_payment_id;

  if v_payment_id is null then
    select id, tenant_id, requested_plan_code, method into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method
      from public.billing_payments where idempotency_key = p_idempotency_key;
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
  end if;
  return v_payment_id;
end;
$$;

create or replace function public.review_billing_payment(
  p_payment_id uuid, p_decision public.billing_payment_status,
  p_failure_code text default null, p_reviewed_by uuid default null
) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payment public.billing_payments%rowtype;
  v_subscription_id uuid;
  v_plan_code text;
  v_interval_months smallint;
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

  if p_decision = 'confirmed' then
    v_plan_code := coalesce(v_payment.requested_plan_code, 'commerce');
    v_interval_months := coalesce(v_payment.requested_interval_months, 1);
    if v_payment.subscription_id is null then
      insert into public.tenant_subscriptions
        (tenant_id, plan_code, status, billing_interval_months, provider,
         current_period_start, current_period_end, trial_ends_at)
      values
        (v_payment.tenant_id, v_plan_code, 'active', v_interval_months, v_payment.provider,
         now(), now() + make_interval(months => v_interval_months), null)
      returning id into v_subscription_id;
      update public.billing_payments set subscription_id = v_subscription_id, updated_at = now()
        where id = v_payment.id;
    else
      v_subscription_id := v_payment.subscription_id;
      update public.tenant_subscriptions set status = 'expired', updated_at = now()
        where tenant_id = v_payment.tenant_id and id <> v_subscription_id and status = 'active';
      update public.tenant_subscriptions set
        plan_code = v_plan_code,
        billing_interval_months = v_interval_months,
        provider = coalesce(v_payment.provider, provider),
        status = 'active', current_period_start = now(),
        current_period_end = now() + make_interval(months => v_interval_months),
        trial_ends_at = null, updated_at = now()
        where id = v_subscription_id and tenant_id = v_payment.tenant_id;
    end if;
  end if;

  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (v_payment.tenant_id, p_reviewed_by, 'billing.payment_reviewed', 'billing_payment', v_payment.id::text,
    jsonb_build_object('from', v_payment.status::text, 'to', p_decision::text, 'method', v_payment.method::text,
      'amount_minor', v_payment.amount_minor, 'currency', v_payment.currency,
      'subscription_id', v_subscription_id, 'requested_plan_code', v_payment.requested_plan_code,
      'failure_code', case when p_decision = 'rejected' then left(coalesce(p_failure_code, 'manual_review_rejected'),80) else null end));
  return true;
end;
$$;

revoke all on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) from public, anon, authenticated;
revoke all on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) to service_role;
grant execute on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) to service_role;
commit;
