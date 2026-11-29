\set ON_ERROR_STOP on

-- Disposable PostgreSQL test; runs only in CI's isolated postgres service.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
end $$;

create table public.public_endpoint_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 1),
  updated_at timestamptz not null
);

\ir ../../supabase/migrations/20261129200500_fix_rate_limit_first_request.sql

begin;
set local role service_role;
do $$
begin
  if public.consume_public_rate_limit(repeat('a', 64), 2, 60) is distinct from true then
    raise exception 'request 1 must be allowed';
  end if;
  if public.consume_public_rate_limit(repeat('a', 64), 2, 60) is distinct from true then
    raise exception 'request 2 must be allowed';
  end if;
  if public.consume_public_rate_limit(repeat('a', 64), 2, 60) is distinct from false then
    raise exception 'request 3 must be denied when the limit is 2';
  end if;
  if public.consume_public_rate_limit('invalid-key', 2, 60) is distinct from false then
    raise exception 'invalid rate-limit key must fail closed';
  end if;
end $$;
rollback;

select 'Rate-limit transactional scenarios passed' as result;
