-- M6: apply promotions atomically in the server-side public checkout.
begin;
alter table public.promotion_redemptions
  add column if not exists customer_phone_normalized text not null default '';

drop function if exists public.create_public_order(text,text,text,text,text,text,jsonb,text);
create or replace function public.create_public_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment text,
  p_delivery_address text,
  p_customer_note text,
  p_items jsonb,
  p_tracking_token_hash text,
  p_promotion_code text
)
returns table(order_id uuid, public_reference text, total_minor integer, discount_minor integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant public.tenants%rowtype;
  v_order_id uuid;
  v_reference text;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_promotion public.promotions%rowtype;
  v_code text := upper(trim(coalesce(p_promotion_code, '')));
  v_normalized_phone text;
  v_customer_id uuid;
  v_existing_uses integer := 0;
  v_item record;
  v_product public.products%rowtype;
  v_qty integer;
begin
  if length(trim(coalesce(p_customer_name, ''))) not between 2 and 120
    or length(trim(coalesce(p_customer_phone, ''))) not between 7 and 40
    or p_fulfillment is null
    or p_fulfillment not in ('pickup', 'delivery')
    or (p_fulfillment = 'delivery' and length(trim(coalesce(p_delivery_address, ''))) < 5)
    or p_tracking_token_hash is null
    or length(p_tracking_token_hash) <> 64
    or p_items is null
    or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'invalid_order_input' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'invalid_order_input' using errcode = '22023';
  end if;

  select * into v_tenant from public.tenants t
    where t.slug = p_slug and t.status in ('trial', 'active');
  if not found then
    raise exception 'store_unavailable' using errcode = 'P0002';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item.value->>'productId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or coalesce(v_item.value->>'quantity','') !~ '^[0-9]{1,2}$' then
      raise exception 'invalid_order_item' using errcode = '22023';
    end if;
    v_qty := (v_item.value->>'quantity')::integer;
    if v_qty < 1 or v_qty > 99 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    select * into v_product from public.products p
      where p.id = (v_item.value->>'productId')::uuid
        and p.tenant_id = v_tenant.id and p.status = 'published';
    if not found then
      raise exception 'product_unavailable' using errcode = 'P0002';
    end if;
    v_subtotal := v_subtotal + (v_product.price_minor * v_qty);
    if v_subtotal > 2000000000 then
      raise exception 'order_total_too_large' using errcode = '22003';
    end if;
  end loop;

  if v_code <> '' then
    select * into v_promotion from public.promotions p
      where p.tenant_id = v_tenant.id
        and p.code = v_code
        and p.is_active = true
        and p.starts_at <= pg_catalog.now()
        and (p.ends_at is null or p.ends_at > pg_catalog.now())
      for update;
    if not found then
      raise exception 'promotion_unavailable' using errcode = '22023';
    end if;
    if v_subtotal < v_promotion.minimum_subtotal_minor then
      raise exception 'promotion_minimum_not_met' using errcode = '22023';
    end if;
    if v_promotion.usage_limit is not null and v_promotion.usage_count >= v_promotion.usage_limit then
      raise exception 'promotion_usage_limit' using errcode = '22023';
    end if;
    v_normalized_phone := public.normalize_customer_phone(p_customer_phone);
    select count(*) into v_existing_uses from public.promotion_redemptions r
      where r.tenant_id = v_tenant.id
        and r.promotion_id = v_promotion.id
        and r.customer_phone_normalized = v_normalized_phone;
    if v_existing_uses >= v_promotion.per_customer_limit then
      raise exception 'promotion_customer_limit' using errcode = '22023';
    end if;

    if v_promotion.discount_type = 'percentage' then
      v_discount := floor((v_subtotal::numeric * v_promotion.discount_value) / 100)::integer;
      if v_promotion.maximum_discount_minor is not null then
        v_discount := least(v_discount, v_promotion.maximum_discount_minor);
      end if;
    else
      v_discount := least(v_subtotal, v_promotion.discount_value);
    end if;
    v_discount := greatest(0, least(v_subtotal, v_discount));
    if v_discount <= 0 then
      raise exception 'promotion_discount_zero' using errcode = '22023';
    end if;
  end if;

  insert into public.orders (
    tenant_id, customer_name, customer_phone, fulfillment, delivery_address,
    customer_note, tracking_token_hash, subtotal_minor, delivery_fee_minor,
    discount_minor, promotion_id, total_minor
  ) values (
    v_tenant.id, trim(p_customer_name), trim(p_customer_phone), p_fulfillment::public.fulfillment_type,
    nullif(trim(coalesce(p_delivery_address, '')), ''), left(trim(coalesce(p_customer_note, '')), 1000),
    p_tracking_token_hash, v_subtotal, 0, v_discount,
    case when v_code = '' then null else v_promotion.id end, v_subtotal - v_discount
  ) returning id, public.orders.public_reference into v_order_id, v_reference;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item.value->>'quantity')::integer;
    select * into v_product from public.products p
      where p.id = (v_item.value->>'productId')::uuid
        and p.tenant_id = v_tenant.id and p.status = 'published';
    insert into public.order_items (
      order_id, tenant_id, product_id, product_name_snapshot, unit_price_minor, quantity, line_total_minor
    ) values (
      v_order_id, v_tenant.id, v_product.id, v_product.name, v_product.price_minor, v_qty, v_product.price_minor * v_qty
    );
  end loop;

  if v_code <> '' then
    select o.customer_id into v_customer_id from public.orders o
      where o.id = v_order_id and o.tenant_id = v_tenant.id;
    insert into public.promotion_redemptions (
      tenant_id, promotion_id, order_id, customer_id, customer_phone_normalized, discount_minor
    ) values (
      v_tenant.id, v_promotion.id, v_order_id, v_customer_id, v_normalized_phone, v_discount
    );
    update public.promotions set usage_count = usage_count + 1, updated_at = pg_catalog.now()
      where tenant_id = v_tenant.id and id = v_promotion.id;
  end if;

  return query select v_order_id, v_reference, v_subtotal - v_discount, v_discount;
end;
$$;

-- Backward-compatible RPC signature for the currently deployed checkout until M6 is released.
create or replace function public.create_public_order(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment text,
  p_delivery_address text,
  p_customer_note text,
  p_items jsonb,
  p_tracking_token_hash text
)
returns table(order_id uuid, public_reference text, total_minor integer)
language sql
security definer
set search_path = ''
as $$
  select result.order_id, result.public_reference, result.total_minor
  from public.create_public_order(
    p_slug, p_customer_name, p_customer_phone, p_fulfillment,
    p_delivery_address, p_customer_note, p_items, p_tracking_token_hash, null::text
  ) result;
$$;

revoke all on function public.create_public_order(text,text,text,text,text,text,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.create_public_order(text,text,text,text,text,text,jsonb,text,text) to service_role;
revoke all on function public.create_public_order(text,text,text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.create_public_order(text,text,text,text,text,text,jsonb,text) to service_role;
commit;
