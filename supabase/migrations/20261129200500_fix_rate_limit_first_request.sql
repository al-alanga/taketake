-- Correct the first-request off-by-one in the rate limiter.
-- A newly inserted key is already counted as request #1 and must be allowed
-- without incrementing it a second time.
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
  v_now timestamptz := pg_catalog.now();
  v_started timestamptz;
  v_count integer;
  v_inserted boolean := false;
begin
  if p_key_hash !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  if pg_catalog.random() < 0.02 then
    delete from public.public_endpoint_rate_limits
      where updated_at < v_now - interval '24 hours';
  end if;

  insert into public.public_endpoint_rate_limits(key_hash, window_started_at, request_count, updated_at)
  values (p_key_hash, v_now, 1, v_now)
  on conflict (key_hash) do nothing
  returning true into v_inserted;

  if coalesce(v_inserted, false) then
    return true;
  end if;

  select window_started_at, request_count
    into v_started, v_count
    from public.public_endpoint_rate_limits
    where key_hash = p_key_hash
    for update;

  if not found then
    -- Defensive retry path if a concurrent cleanup removed the row.
    insert into public.public_endpoint_rate_limits(key_hash, window_started_at, request_count, updated_at)
    values (p_key_hash, v_now, 1, v_now)
    on conflict (key_hash) do nothing;
    return true;
  end if;

  if v_started <= v_now - pg_catalog.make_interval(secs => p_window_seconds) then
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
