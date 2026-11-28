create table if not exists public.public_endpoint_rate_limits (
  key_hash text primary key check (length(key_hash) = 64),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.public_endpoint_rate_limits enable row level security;
revoke all on public.public_endpoint_rate_limits from public, anon, authenticated;

create or replace function public.consume_public_rate_limit(p_key_hash text, p_limit integer default 30, p_window_seconds integer default 60)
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
