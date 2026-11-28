-- M5 hardening: return an idempotent replay before touching subscription state.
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
  v_provider text;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_tenant_id is null or p_plan_code is null or p_idempotency_key is null
    or length(p_idempotency_key) not between 12 and 200 then raise exception 'invalid_billing_request' using errcode = '22023'; end if;
  if p_method not in ('mpesa_manual', 'emola_manual', 'bank_transfer') then raise exception 'unsupported_manual_method' using errcode = '22023'; end if;
  if p_proof_storage_path is null or length(p_proof_storage_path) > 500
    or p_proof_storage_path not like p_tenant_id::text || '/%' or p_submitted_by is null then raise exception 'private_proof_required' using errcode = '22023'; end if;

  -- Idempotency is resolved before subscription changes, so retries cannot mutate the active plan.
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
    order by created_at desc limit 1 for update;
  v_provider := case p_method when 'mpesa_manual' then 'mpesa' when 'emola_manual' then 'emola' else 'bank_transfer' end;
  if not found then
    insert into public.tenant_subscriptions (tenant_id, plan_code, status, billing_interval_months, provider)
    values (p_tenant_id, v_plan.code, 'trialing', v_plan.interval_months, v_provider) returning * into v_subscription;
  else
    update public.tenant_subscriptions set plan_code = v_plan.code, billing_interval_months = v_plan.interval_months,
      provider = v_provider, updated_at = now() where id = v_subscription.id returning * into v_subscription;
  end if;
  insert into public.billing_payments
    (tenant_id, subscription_id, amount_minor, currency, method, status, provider, idempotency_key, proof_storage_path, submitted_by)
  values
    (p_tenant_id, v_subscription.id, v_plan.amount_minor, v_plan.currency, p_method, 'submitted', v_provider, p_idempotency_key, p_proof_storage_path, p_submitted_by)
  on conflict (idempotency_key) do nothing returning id into v_payment_id;
  if v_payment_id is null then
    select id, tenant_id into v_payment_id, v_existing_tenant from public.billing_payments where idempotency_key = p_idempotency_key;
    if v_existing_tenant <> p_tenant_id then raise exception 'idempotency_key_conflict' using errcode = '23505'; end if;
  end if;
  return v_payment_id;
end;
$$;
revoke all on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) to service_role;
commit;