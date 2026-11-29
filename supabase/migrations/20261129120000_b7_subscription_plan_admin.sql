-- B7: auditable plan catalogue maintenance for platform administrators.
create or replace function public.admin_update_subscription_plan(
  p_code text,
  p_name text,
  p_amount_minor integer,
  p_interval_months smallint,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old public.subscription_plans%rowtype;
begin
  if v_actor is null or not exists (
    select 1 from public.platform_admins pa where pa.user_id = v_actor
  ) then
    raise exception 'platform_admin_required' using errcode = '42501';
  end if;

  if p_code is null or length(trim(p_code)) = 0
     or p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 100
     or p_amount_minor is null or p_amount_minor < 0
     or p_interval_months not in (1, 3, 6, 12)
     or p_is_active is null then
    raise exception 'invalid_plan_data' using errcode = '22023';
  end if;

  select * into v_old from public.subscription_plans
  where code = p_code for update;

  if not found then
    raise exception 'subscription_plan_not_found' using errcode = 'P0002';
  end if;

  if v_old.name = trim(p_name)
     and v_old.amount_minor = p_amount_minor
     and v_old.interval_months = p_interval_months
     and v_old.is_active = p_is_active then
    return jsonb_build_object('code', p_code, 'changed', false);
  end if;

  update public.subscription_plans
  set name = trim(p_name),
      amount_minor = p_amount_minor,
      interval_months = p_interval_months,
      is_active = p_is_active,
      updated_at = now()
  where code = p_code;

  insert into public.audit_logs (
    tenant_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    null, v_actor, 'platform.subscription_plan_updated', 'subscription_plan', p_code,
    jsonb_build_object(
      'previous_name', v_old.name, 'new_name', trim(p_name),
      'previous_amount_minor', v_old.amount_minor, 'new_amount_minor', p_amount_minor,
      'previous_interval_months', v_old.interval_months, 'new_interval_months', p_interval_months,
      'previous_is_active', v_old.is_active, 'new_is_active', p_is_active
    )
  );

  return jsonb_build_object('code', p_code, 'changed', true);
end;
$$;

revoke all on function public.admin_update_subscription_plan(text, text, integer, smallint, boolean) from public, anon;
grant execute on function public.admin_update_subscription_plan(text, text, integer, smallint, boolean) to authenticated;
