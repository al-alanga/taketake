-- Remove the active M-Pesa Open API configuration and session-test flow.
-- Manual M-Pesa/e-Mola/bank-transfer proof submission remains supported.
begin;

-- Remove API-only RPCs regardless of their historical parameter signature.
do $$
declare f record;
begin
  for f in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as identity_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'admin_save_mpesa_configuration',
        'admin_get_mpesa_configuration',
        'admin_get_mpesa_runtime_credentials'
      )
  loop
    execute format('drop function %I.%I(%s)', f.nspname, f.proname, f.identity_args);
  end loop;
end $$;

-- Remove only the Vault secret referenced by the old singleton configuration.
do $$
declare v_secret_id uuid;
begin
  if to_regclass('public.mpesa_configuration') is not null then
    select credentials_secret_id into v_secret_id
    from public.mpesa_configuration
    where id = true;
    if v_secret_id is not null and to_regprocedure('vault.delete_secret(uuid)') is not null then
      execute 'select vault.delete_secret($1)' using v_secret_id;
    end if;
  end if;
end $$;

drop table if exists public.mpesa_configuration;

-- New public interest requests may select only the manual payment methods.
alter table public.leads drop constraint if exists leads_payment_preference_check;
alter table public.leads
  add constraint leads_payment_preference_check
  check (
    payment_preference is null or payment_preference in (
      'M-Pesa — carteira manual',
      'e-Mola — carteira manual',
      'Transferência bancária'
    )
  );

commit;
