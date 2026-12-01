-- Keep the trusted checkout RPC aligned with public storefront eligibility.
-- Existing idempotent retries are deliberately recovered before checking current
-- storefront status; only creation of a new order requires an eligible store.
create or replace function public.create_public_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment text,
  p_delivery_address text,
  p_customer_note text,
  p_items jsonb,
  p_tracking_token_hash text,
  p_request_key uuid,
  p_request_payload_hash text,
  p_promotion_code text
)
returns table(order_id uuid, public_reference text, total_minor integer, discount_minor integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order_id uuid;
  v_existing_hash text;
  v_existing_order uuid;
  v_reference text;
  v_total integer;
  v_discount integer;
  v_tenant_id uuid;
  v_tenant_status text;
  v_brand jsonb;
begin
  if p_request_key is null
    or p_request_payload_hash is null
    or p_request_payload_hash !~ '^[0-9a-f]{64}$'
    or p_slug is null
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'invalid_order_input' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_request_key::text, 0)
  );

  select i.payload_hash, i.order_id
    into v_existing_hash, v_existing_order
  from public.public_order_idempotency i
  where i.request_key = p_request_key
  for update;

  if found then
    if v_existing_hash <> p_request_payload_hash then
      raise exception 'idempotency_key_conflict' using errcode = '22023';
    end if;

    select o.public_reference, o.total_minor, o.discount_minor
      into v_reference, v_total, v_discount
    from public.orders o
    where o.id = v_existing_order;

    if not found then
      raise exception 'idempotency_order_missing' using errcode = 'P0002';
    end if;

    return query select v_existing_order, v_reference, v_total, v_discount;
    return;
  end if;

  -- Lock tenant lifecycle/visibility against concurrent suspension or changes.
  select t.id, t.status::text, t.brand
    into v_tenant_id, v_tenant_status, v_brand
  from public.tenants t
  where t.slug = p_slug
  for share;

  if not found
    or v_tenant_status not in ('trial', 'active')
    or coalesce(v_brand->>'non_production', 'false') = 'true' then
    raise exception 'store_unavailable' using errcode = 'P0002';
  end if;

  select c.order_id, c.public_reference, c.total_minor, c.discount_minor
    into v_order_id, v_reference, v_total, v_discount
  from public.create_public_order(
    p_slug,
    p_customer_name,
    p_customer_phone,
    p_fulfillment,
    p_delivery_address,
    p_customer_note,
    p_items,
    p_tracking_token_hash,
    p_promotion_code
  ) c;

  if v_order_id is null then
    raise exception 'order_creation_failed' using errcode = 'P0001';
  end if;

  insert into public.public_order_idempotency(
    tenant_slug, request_key, payload_hash, order_id
  ) values (
    p_slug, p_request_key, p_request_payload_hash, v_order_id
  );

  return query select v_order_id, v_reference, v_total, v_discount;
end;
$function$;

revoke all on function public.create_public_order(text, text, text, text, text, text, jsonb, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_public_order(text, text, text, text, text, text, jsonb, text, uuid, text, text) to service_role;
