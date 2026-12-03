-- M5 transactional lifecycle regression test.
-- Run only in a non-production/staging database. Every write is rolled back.
begin;
set local request.jwt.claim.role = 'service_role';

do $$
declare
  v_actor uuid;
  v_reject_tenant uuid;
  v_confirm_tenant uuid;
  v_existing_tenant uuid;
  v_payment uuid;
  v_retry uuid;
  v_sub_id uuid;
  v_plan text;
  v_status text;
  v_count integer;
  v_conflict boolean := false;
  v_key text := 'm5-idempotency-' || gen_random_uuid()::text;
  v_review_search_path text;
begin
  select setting into v_review_search_path
  from pg_proc p
  cross join lateral pg_options_to_table(p.proconfig) option
  where p.oid = 'public.review_billing_payment(uuid, public.billing_payment_status, text, uuid)'::regprocedure
    and option.option_name = 'search_path';
  if v_review_search_path is distinct from '' then
    raise exception 'FAIL: billing review SECURITY DEFINER search_path is not empty';
  end if;
  select id into v_actor from auth.users order by created_at limit 1;
  if v_actor is null then raise exception 'M5 test requires at least one auth user'; end if;

  insert into public.tenants(name, slug) values ('M5 rollback test rejected', 'm5-test-reject-' || gen_random_uuid()::text) returning id into v_reject_tenant;
  insert into public.tenants(name, slug) values ('M5 rollback test confirmed', 'm5-test-confirm-' || gen_random_uuid()::text) returning id into v_confirm_tenant;
  insert into public.tenants(name, slug) values ('M5 rollback test existing sub', 'm5-test-existing-' || gen_random_uuid()::text) returning id into v_existing_tenant;

  -- Idempotent replay returns the same payment; a different plan with the same key is rejected.
  v_payment := public.submit_billing_payment(v_reject_tenant, 'commerce', 'mpesa_manual', v_key, v_reject_tenant::text || '/proof.pdf', v_actor);
  v_retry := public.submit_billing_payment(v_reject_tenant, 'commerce', 'mpesa_manual', v_key, v_reject_tenant::text || '/proof.pdf', v_actor);
  if v_payment <> v_retry then raise exception 'FAIL: idempotent retry returned a different payment'; end if;
  v_conflict := false;
  begin
    perform public.submit_billing_payment(v_reject_tenant, 'growth', 'bank_transfer', 'm5-pending-' || gen_random_uuid()::text, v_reject_tenant::text || '/another-proof.pdf', v_actor);
  exception when sqlstate '55000' then
    if sqlerrm = 'payment_already_pending' then v_conflict := true; else raise; end if;
  end;
  if not v_conflict then raise exception 'FAIL: second pending payment was accepted'; end if;
  begin
    perform public.submit_billing_payment(v_reject_tenant, 'growth', 'mpesa_manual', v_key, v_reject_tenant::text || '/proof.pdf', v_actor);
  exception when sqlstate '23505' then v_conflict := true;
  end;
  if not v_conflict then raise exception 'FAIL: reused idempotency key with different plan was accepted'; end if;
  v_conflict := false;
  begin
    perform public.submit_billing_payment(v_reject_tenant, 'commerce', 'mpesa_manual', v_key, v_reject_tenant::text || '/different-proof.pdf', v_actor);
  exception when sqlstate '23505' then v_conflict := true;
  end;
  if not v_conflict then raise exception 'FAIL: reused idempotency key with different proof was accepted'; end if;

  -- Rejected first payment never creates a subscription.
  select count(*) into v_count from public.tenant_subscriptions where tenant_id = v_reject_tenant;
  if v_count <> 0 then raise exception 'FAIL: subscription created before confirmation'; end if;
  perform public.review_billing_payment(v_payment, 'rejected', 'm5_test_rejection', v_actor);
  select count(*) into v_count from public.tenant_subscriptions where tenant_id = v_reject_tenant;
  if v_count <> 0 then raise exception 'FAIL: rejected payment left a subscription'; end if;

  -- Confirmed first payment creates an active subscription for the requested plan.
  v_payment := public.submit_billing_payment(v_confirm_tenant, 'growth', 'emola_manual', 'm5-confirm-' || gen_random_uuid()::text, v_confirm_tenant::text || '/proof.pdf', v_actor);
  select status into v_status from public.billing_payments where id = v_payment;
  if v_status <> 'submitted' then raise exception 'FAIL: payment not submitted'; end if;
  perform public.review_billing_payment(v_payment, 'confirmed', null, v_actor);
  select subscription_id into v_sub_id from public.billing_payments where id = v_payment;
  select plan_code, status into v_plan, v_status from public.tenant_subscriptions where id = v_sub_id and tenant_id = v_confirm_tenant;
  if v_plan <> 'growth' or v_status <> 'active' then raise exception 'FAIL: confirmation did not activate requested plan'; end if;

  -- Existing plan remains unchanged while pending, then changes after confirmation.
  insert into public.tenant_subscriptions(tenant_id, plan_code, status, billing_interval_months, provider)
  values (v_existing_tenant, 'commerce', 'active', 1, 'mpesa') returning id into v_sub_id;
  v_payment := public.submit_billing_payment(v_existing_tenant, 'growth', 'mpesa_manual', 'm5-change-' || gen_random_uuid()::text, v_existing_tenant::text || '/proof.pdf', v_actor);
  select plan_code into v_plan from public.tenant_subscriptions where id = v_sub_id;
  if v_plan <> 'commerce' then raise exception 'FAIL: plan changed before payment confirmation'; end if;
  perform public.review_billing_payment(v_payment, 'confirmed', null, v_actor);
  select plan_code, status into v_plan, v_status from public.tenant_subscriptions where id = v_sub_id;
  if v_plan <> 'growth' or v_status <> 'active' then raise exception 'FAIL: confirmed plan change not applied'; end if;

  -- Review is single-use.
  v_conflict := false;
  begin
    perform public.review_billing_payment(v_payment, 'rejected', 'duplicate_review', v_actor);
  exception when sqlstate '55000' then v_conflict := true;
  end;
  if not v_conflict then raise exception 'FAIL: duplicate review unexpectedly succeeded'; end if;
end $$;
rollback;
