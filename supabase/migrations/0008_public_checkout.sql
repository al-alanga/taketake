-- Public checkout: server-validated, atomic order creation.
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
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant public.tenants%rowtype;
  v_order_id uuid;
  v_reference text;
  v_subtotal integer := 0;
  v_item record;
  v_product public.products%rowtype;
  v_qty integer;
begin
  if length(trim(coalesce(p_customer_name, ''))) not between 2 and 120
    or length(trim(coalesce(p_customer_phone, ''))) not between 7 and 40
    or p_fulfillment not in ('pickup', 'delivery')
    or (p_fulfillment = 'delivery' and length(trim(coalesce(p_delivery_address, ''))) < 5)
    or length(coalesce(p_tracking_token_hash, '')) <> 64
    or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1
    or jsonb_array_length(p_items) > 50 then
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

  insert into public.orders (
    tenant_id, customer_name, customer_phone, fulfillment, delivery_address,
    customer_note, tracking_token_hash, subtotal_minor, delivery_fee_minor, total_minor
  ) values (
    v_tenant.id, trim(p_customer_name), trim(p_customer_phone), p_fulfillment::public.fulfillment_type,
    nullif(trim(coalesce(p_delivery_address, '')), ''), left(trim(coalesce(p_customer_note, '')), 1000),
    p_tracking_token_hash, v_subtotal, 0, v_subtotal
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

  return query select v_order_id, v_reference, v_subtotal;
end;
$$;

revoke all on function public.create_public_order(text,text,text,text,text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.create_public_order(text,text,text,text,text,text,jsonb,text) to service_role;
