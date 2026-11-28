-- M5 hardening: prevent multiple unresolved manual payment requests per tenant.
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
  v_existing_proof text;
  v_existing_submitter uuid;
  v_provider text;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_tenant_id is null or p_plan_code is null or p_idempotency_key is null
    or length(p_idempotency_key) not between 12 and 200 then raise exception 'invalid_billing_request' using errcode = '22023'; end if;
  if p_method not in ('mpesa_manual', 'emola_manual', 'bank_transfer') then raise exception 'unsupported_manual_method' using errcode = '22023'; end if;
  if p_proof_storage_path is null or length(p_proof_storage_path) > 500
    or p_proof_storage_path not like p_tenant_id::text || '/%' or p_submitted_by is null then raise exception 'private_proof_required' using errcode = '22023'; end if;

  select id, tenant_id, requested_plan_code, method, proof_storage_path, submitted_by into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method, v_existing_proof, v_existing_submitter
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method or v_existing_proof is distinct from p_proof_storage_path or v_existing_submitter is distinct from p_submitted_by then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return v_payment_id;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text, 0));
  select id, tenant_id, requested_plan_code, method, proof_storage_path, submitted_by into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method, v_existing_proof, v_existing_submitter
    from public.billing_payments where idempotency_key = p_idempotency_key;
  if found then
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method or v_existing_proof is distinct from p_proof_storage_path or v_existing_submitter is distinct from p_submitted_by then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return v_payment_id;
  end if;

  -- A tenant may have only one unresolved manual payment; the same idempotency key was handled above.
  if exists (select 1 from public.billing_payments where tenant_id = p_tenant_id and status = 'submitted') then
    raise exception 'payment_already_pending' using errcode = '55000';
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
    select id, tenant_id, requested_plan_code, method, proof_storage_path, submitted_by into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method, v_existing_proof, v_existing_submitter
      from public.billing_payments where idempotency_key = p_idempotency_key;
    if v_existing_tenant <> p_tenant_id or v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method or v_existing_proof is distinct from p_proof_storage_path or v_existing_submitter is distinct from p_submitted_by then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
  end if;
  return v_payment_id;
end;
$$;




revoke all on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_billing_payment(uuid, text, public.billing_payment_method, text, text, uuid) to service_role;
commit;
