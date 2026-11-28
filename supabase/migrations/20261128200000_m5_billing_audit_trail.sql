-- M5: audit billing decisions and M-Pesa configuration changes without recording secrets.
begin;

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
    update public.tenant_subscriptions set status = 'active', current_period_start = now(),
      current_period_end = now() + make_interval(months => billing_interval_months),
      trial_ends_at = null, updated_at = now()
      where id = v_payment.subscription_id and tenant_id = v_payment.tenant_id;
  end if;
  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (v_payment.tenant_id, p_reviewed_by, 'billing.payment_reviewed', 'billing_payment', v_payment.id::text,
    jsonb_build_object('from', v_payment.status::text, 'to', p_decision::text, 'method', v_payment.method::text,
      'amount_minor', v_payment.amount_minor, 'currency', v_payment.currency,
      'subscription_id', v_payment.subscription_id, 'failure_code', case when p_decision = 'rejected' then left(coalesce(p_failure_code, 'manual_review_rejected'),80) else null end));
  return true;
end;
$$;

create or replace function public.admin_save_mpesa_configuration(
  p_environment text, p_service_provider_code text, p_api_host text, p_api_origin text,
  p_country text, p_currency text, p_api_key text, p_public_key text, p_enable boolean, p_updated_by uuid
) returns jsonb language plpgsql security definer set search_path = public, vault, pg_temp as $$
declare v_secret_id uuid; v_secret jsonb; v_existing public.mpesa_configuration%rowtype;
begin
  if p_environment not in ('sandbox','production') or p_country <> 'MZ' or p_currency <> 'MZN'
    or length(trim(coalesce(p_service_provider_code,''))) not between 1 and 40
    or p_updated_by is null then raise exception 'invalid_mpesa_configuration' using errcode = '22023'; end if;
  if (p_environment = 'sandbox' and p_api_host <> 'api.sandbox.vm.co.mz')
    or (p_environment = 'production' and p_api_host <> 'api.vm.co.mz') then
    raise exception 'invalid_mpesa_gateway_host' using errcode = '22023';
  end if;
  if p_api_origin !~ '^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$' then raise exception 'invalid_mpesa_origin' using errcode = '22023'; end if;
  select * into v_existing from public.mpesa_configuration where id = true for update;
  if coalesce(trim(p_api_key),'') = '' or coalesce(trim(p_public_key),'') = '' then
    if not found or v_existing.credentials_secret_id is null then raise exception 'credentials_required' using errcode = '22023'; end if;
    v_secret_id := v_existing.credentials_secret_id;
  else
    v_secret := jsonb_build_object('api_key', p_api_key, 'public_key', p_public_key);
    if found and v_existing.credentials_secret_id is not null then
      v_secret_id := v_existing.credentials_secret_id;
      perform vault.update_secret(v_secret_id, v_secret::text, 'taketake_mpesa_credentials', 'TakeTake M-Pesa Open API credentials');
    else v_secret_id := vault.create_secret(v_secret::text, 'taketake_mpesa_credentials', 'TakeTake M-Pesa Open API credentials');
    end if;
  end if;
  insert into public.mpesa_configuration (id, environment, service_provider_code, api_host, api_origin, country, currency, enabled, credentials_secret_id, updated_by, updated_at)
  values (true, p_environment, trim(p_service_provider_code), p_api_host, trim(p_api_origin), p_country, p_currency, p_enable, v_secret_id, p_updated_by, now())
  on conflict (id) do update set environment=excluded.environment, service_provider_code=excluded.service_provider_code,
    api_host=excluded.api_host, api_origin=excluded.api_origin, country=excluded.country, currency=excluded.currency,
    enabled=excluded.enabled, credentials_secret_id=excluded.credentials_secret_id, updated_by=excluded.updated_by, updated_at=now();
  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (null, p_updated_by, 'billing.mpesa_configuration_updated', 'mpesa_configuration', 'singleton',
    jsonb_build_object('environment',p_environment,'service_provider_code',trim(p_service_provider_code),
      'api_host',p_api_host,'api_origin',trim(p_api_origin),'country',p_country,'currency',p_currency,
      'enabled',p_enable,'credentials_rotated',coalesce(trim(p_api_key),'') <> '' and coalesce(trim(p_public_key),'') <> ''));
  return jsonb_build_object('configured', true, 'credentials_configured', true, 'environment', p_environment,
    'service_provider_code', trim(p_service_provider_code), 'api_host', p_api_host, 'api_origin', trim(p_api_origin),
    'country', p_country, 'currency', p_currency, 'enabled', p_enable, 'updated_at', now());
end;
$$;
revoke all on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) from public, anon, authenticated;
revoke all on function public.admin_save_mpesa_configuration(text,text,text,text,text,text,text,text,boolean,uuid) from public, anon, authenticated;
grant execute on function public.review_billing_payment(uuid, public.billing_payment_status, text, uuid) to service_role;
grant execute on function public.admin_save_mpesa_configuration(text,text,text,text,text,text,text,text,boolean,uuid) to service_role;
commit;