-- Security hardening: bounded rate-limit storage and private proof-upload bucket.
-- Existing migrations are intentionally not renamed because production migration
-- history may already contain their original versions.

create index if not exists public_endpoint_rate_limits_updated_at_idx
  on public.public_endpoint_rate_limits (updated_at);

create or replace function public.consume_public_rate_limit(
  p_key_hash text,
  p_limit integer default 30,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_started timestamptz;
  v_count integer;
begin
  if p_key_hash !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  -- Opportunistic, bounded-frequency cleanup prevents this table growing forever.
  if random() < 0.02 then
    delete from public.public_endpoint_rate_limits
      where updated_at < v_now - interval '24 hours';
  end if;

  insert into public.public_endpoint_rate_limits(key_hash, window_started_at, request_count, updated_at)
  values (p_key_hash, v_now, 1, v_now)
  on conflict (key_hash) do nothing;

  select window_started_at, request_count
    into v_started, v_count
    from public.public_endpoint_rate_limits
    where key_hash = p_key_hash
    for update;

  if v_started <= v_now - make_interval(secs => p_window_seconds) then
    update public.public_endpoint_rate_limits
      set window_started_at = v_now, request_count = 1, updated_at = v_now
      where key_hash = p_key_hash;
    return true;
  end if;

  if v_count >= p_limit then
    return false;
  end if;

  update public.public_endpoint_rate_limits
    set request_count = request_count + 1, updated_at = v_now
    where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.consume_public_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_rate_limit(text, integer, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'billing-proofs',
  'billing-proofs',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
