-- M5 fix: align persisted M-Pesa host configuration with the admin API and runtime session test.
begin;

alter table public.mpesa_configuration
  add column if not exists api_host text;

-- Backfill the new host column from the saved environment before enforcing constraints.
update public.mpesa_configuration
set api_host = case environment
  when 'production' then 'api.vm.co.mz'
  else 'api.sandbox.vm.co.mz'
end
where api_host is null
   or (environment = 'production' and api_host <> 'api.vm.co.mz')
   or (environment = 'sandbox' and api_host <> 'api.sandbox.vm.co.mz');

alter table public.mpesa_configuration
  alter column api_host set default 'api.sandbox.vm.co.mz',
  alter column api_host set not null;

alter table public.mpesa_configuration
  drop constraint if exists mpesa_configuration_api_host_check;
alter table public.mpesa_configuration
  add constraint mpesa_configuration_api_host_check
  check (api_host in ('api.sandbox.vm.co.mz', 'api.vm.co.mz'));

drop function if exists public.admin_save_mpesa_configuration(text,text,text,text,text,text,text,boolean,uuid);

create or replace function public.admin_save_mpesa_configuration(
  p_environment text,
  p_service_provider_code text,
  p_api_host text,
  p_api_origin text,
  p_country text,
  p_currency text,
  p_api_key text,
  p_public_key text,
  p_enable boolean,
  p_updated_by uuid
) returns jsonb
language plpgsql security definer set search_path = public, vault, pg_temp as $$
declare
  v_secret_id uuid;
  v_secret jsonb;
  v_existing public.mpesa_configuration%rowtype;
begin
  if p_environment not in ('sandbox','production')
    or p_country <> 'MZ' or p_currency <> 'MZN'
    or length(trim(coalesce(p_service_provider_code,''))) not between 1 and 40
    or length(trim(coalesce(p_api_origin,''))) not between 1 and 255
    or p_updated_by is null then
    raise exception 'invalid_mpesa_configuration' using errcode = '22023';
  end if;

  if (p_environment = 'sandbox' and p_api_host <> 'api.sandbox.vm.co.mz')
    or (p_environment = 'production' and p_api_host <> 'api.vm.co.mz') then
    raise exception 'invalid_mpesa_host_for_environment' using errcode = '22023';
  end if;
  if p_api_origin !~ '^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$' then
    raise exception 'invalid_mpesa_origin' using errcode = '22023';
  end if;

  select * into v_existing from public.mpesa_configuration where id = true for update;
  if coalesce(trim(p_api_key),'') = '' or coalesce(trim(p_public_key),'') = '' then
    if not found or v_existing.credentials_secret_id is null then
      raise exception 'credentials_required' using errcode = '22023';
    end if;
    v_secret_id := v_existing.credentials_secret_id;
  else
    v_secret := jsonb_build_object('api_key', p_api_key, 'public_key', p_public_key);
    if found and v_existing.credentials_secret_id is not null then
      v_secret_id := v_existing.credentials_secret_id;
      perform vault.update_secret(v_secret_id, v_secret::text, 'taketake_mpesa_credentials', 'TakeTake M-Pesa Open API credentials');
    else
      v_secret_id := vault.create_secret(v_secret::text, 'taketake_mpesa_credentials', 'TakeTake M-Pesa Open API credentials');
    end if;
  end if;

  insert into public.mpesa_configuration
    (id, environment, service_provider_code, api_host, api_origin, country, currency,
     enabled, credentials_secret_id, updated_by, updated_at)
  values
    (true, p_environment, trim(p_service_provider_code), p_api_host, trim(p_api_origin),
     p_country, p_currency, p_enable, v_secret_id, p_updated_by, now())
  on conflict (id) do update set
    environment = excluded.environment,
    service_provider_code = excluded.service_provider_code,
    api_host = excluded.api_host,
    api_origin = excluded.api_origin,
    country = excluded.country,
    currency = excluded.currency,
    enabled = excluded.enabled,
    credentials_secret_id = excluded.credentials_secret_id,
    updated_by = excluded.updated_by,
    updated_at = now();

  return jsonb_build_object(
    'environment', p_environment,
    'service_provider_code', trim(p_service_provider_code),
    'api_host', p_api_host,
    'api_origin', trim(p_api_origin),
    'country', p_country,
    'currency', p_currency,
    'enabled', p_enable,
    'configured', true,
    'updated_at', now()
  );
end;
$$;

create or replace function public.admin_get_mpesa_configuration()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_config public.mpesa_configuration%rowtype;
begin
  select * into v_config from public.mpesa_configuration where id = true;
  if not found then return jsonb_build_object('configured', false, 'enabled', false); end if;
  return jsonb_build_object(
    'configured', v_config.credentials_secret_id is not null,
    'environment', v_config.environment,
    'service_provider_code', v_config.service_provider_code,
    'api_host', v_config.api_host,
    'api_origin', v_config.api_origin,
    'country', v_config.country,
    'currency', v_config.currency,
    'enabled', v_config.enabled,
    'updated_at', v_config.updated_at
  );
end;
$$;

create or replace function public.admin_get_mpesa_runtime_credentials()
returns jsonb language plpgsql security definer set search_path = public, vault, pg_temp as $$
declare v_config public.mpesa_configuration%rowtype; v_secret text;
begin
  select * into v_config from public.mpesa_configuration where id = true and enabled = true;
  if not found or v_config.credentials_secret_id is null then
    raise exception 'mpesa_not_configured' using errcode = 'P0002';
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where id = v_config.credentials_secret_id;
  if v_secret is null then
    raise exception 'mpesa_credentials_unavailable' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'environment', v_config.environment,
    'service_provider_code', v_config.service_provider_code,
    'api_host', v_config.api_host,
    'api_origin', v_config.api_origin,
    'country', v_config.country,
    'currency', v_config.currency,
    'credentials', v_secret::jsonb
  );
end;
$$;

revoke all on function public.admin_save_mpesa_configuration(text,text,text,text,text,text,text,text,boolean,uuid) from public, anon, authenticated;
revoke all on function public.admin_get_mpesa_configuration() from public, anon, authenticated;
revoke all on function public.admin_get_mpesa_runtime_credentials() from public, anon, authenticated;
grant execute on function public.admin_save_mpesa_configuration(text,text,text,text,text,text,text,text,boolean,uuid) to service_role;
grant execute on function public.admin_get_mpesa_configuration() to service_role;
grant execute on function public.admin_get_mpesa_runtime_credentials() to service_role;

commit;
