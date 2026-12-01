-- Align the public checkout API with the live create_public_order signature
-- while making retries idempotent. Apply through the normal migration process;
-- this file is not applied to any database by this commit.
begin;

create table if not exists public.public_order_idempotency (
  tenant_slug text not null,
  request_key uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  order_id uuid not null references public.orders(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (tenant_slug, request_key)
);

alter table public.public_order_idempotency enable row level security;
revoke all on table public.public_order_idempotency from public, anon, authenticated;
grant select, insert, update, delete on table public.public_order_idempotency to service_role;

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
set search_path to ''
as $function$
declare
  v_order_id uuid;
  v_existing_hash text;
  v_existing_order uuid;
  v_reference text;
  v_total integer;
  v_discount integer;
begin
  if p_request_key is null
    or p_request_payload_hash is null
    or p_request_payload_hash !~ '^[0-9a-f]{64}$'
    or p_slug is null
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'invalid_order_input' using errcode = '22023';
  end if;

  -- Serialize retries of the same logical request before looking up or creating
  -- the order. The lock is transaction-scoped and does not persist state.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_slug || ':' || p_request_key::text, 0)
  );

  select i.payload_hash, i.order_id
    into v_existing_hash, v_existing_order
  from public.public_order_idempotency i
  where i.tenant_slug = p_slug and i.request_key = p_request_key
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

  -- Delegate pricing, availability, promotion limits and order/item writes to
  -- the existing, transactionally validated database implementation.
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

commit;
