create or replace function public.get_public_order_status(p_tracking_token_hash text)
returns table(public_reference text, status text, fulfillment text, total_minor integer, currency char(3), created_at timestamptz, updated_at timestamptz, items jsonb)
language sql
security definer
set search_path = ''
stable
as $$
  select o.public_reference, o.status::text, o.fulfillment::text, o.total_minor, o.currency, o.created_at, o.updated_at,
    coalesce((select jsonb_agg(jsonb_build_object('name', oi.product_name_snapshot, 'quantity', oi.quantity, 'lineTotalMinor', oi.line_total_minor) order by oi.created_at)
      from public.order_items oi where oi.order_id = o.id), '[]'::jsonb)
  from public.orders o
  where length(coalesce(p_tracking_token_hash, '')) = 64
    and o.tracking_token_hash = p_tracking_token_hash;
$$;
revoke all on function public.get_public_order_status(text) from public, anon, authenticated;
grant execute on function public.get_public_order_status(text) to service_role;
