-- Private landing-page interest requests. No public table reads are granted.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  business_name text not null check (char_length(trim(business_name)) between 2 and 120),
  phone text not null check (char_length(trim(phone)) between 7 and 30),
  email text,
  interest text not null check (char_length(trim(interest)) between 2 and 160),
  consent_at timestamptz not null,
  source text not null default 'landing' check (source = 'landing'),
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
-- Only server-side trusted database access can insert/read lead records.
-- Do not add anon/authenticated policies for this table.
