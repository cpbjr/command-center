-- Minimal stand-in for the live WPA project shape that the dashboard migration touches.
-- Shape only. No live data, no connection to Supabase.

create schema wpa;
create schema books;

create type wpa.lifecycle_stage as enum (
  'identified',
  'new_prospect',
  'lead',
  'client',
  'dropped',
  'relationship_ended'
);

create table wpa.wpa_businesses (
  id text primary key,
  name text,
  lifecycle_stage wpa.lifecycle_stage not null default 'identified',
  lead_source text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Live trigger on businesses: every update bumps updated_at.
create function wpa.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_set_updated_at
  before update on wpa.wpa_businesses
  for each row
  execute function wpa.set_updated_at();

create table wpa.wpa_activity (
  id serial primary key,
  business_id text,
  type text,
  summary text,
  occurred_at timestamptz default now(),
  created_at timestamptz default now(),
  actor text,
  constraint wpa_activity_type_check
    check (type = any (array['call', 'email', 'meeting', 'text', 'action', 'note', 'stage_change']))
);

create table wpa.wpa_contracts (
  id serial primary key,
  business_id text,
  monthly_revenue numeric,
  status text
);

create table books.members (
  user_id uuid primary key,
  role text,
  created_at timestamptz default now()
);

-- Live access shape: every signed-in user gets full access to the wpa tables.
revoke all on schema wpa, books from public;
grant usage on schema wpa, books to authenticated;
grant all on wpa.wpa_businesses, wpa.wpa_activity, wpa.wpa_contracts to authenticated;
grant usage, select on all sequences in schema wpa to authenticated;
grant execute on function wpa.set_updated_at() to authenticated;

alter table wpa.wpa_businesses enable row level security;
alter table wpa.wpa_activity enable row level security;
alter table wpa.wpa_contracts enable row level security;

create policy authenticated_full_access on wpa.wpa_businesses
  for all to authenticated using (true) with check (true);

create policy authenticated_full_access on wpa.wpa_activity
  for all to authenticated using (true) with check (true);

create policy authenticated_full_access on wpa.wpa_contracts
  for all to authenticated using (true) with check (true);

-- books.members is member-only. can_read() is security invoker, so the caller
-- needs select and a policy that shows a member only their own row.
alter table books.members enable row level security;
grant select on books.members to authenticated;

create policy members_read_own on books.members
  for select to authenticated using (user_id = auth.uid());
