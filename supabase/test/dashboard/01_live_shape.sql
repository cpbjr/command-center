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

-- is_member() mirrors the live function and the can_read pattern: security
-- invoker, so the caller's own row in books.members decides the answer. It is
-- the source every live books table policy uses.
create or replace function books.is_member()
returns boolean
language sql
stable
security invoker
as $$
  select exists (
    select 1 from books.members where user_id = auth.uid()
  );
$$;

revoke all on function books.is_member() from public;
grant execute on function books.is_member() to authenticated;

-- Live books shape for the money views. Columns as listed by Oscar on
-- 2026-12-02. Shape only, no live data.
create table books.transactions (
  id uuid primary key default gen_random_uuid(),
  "date" date,
  description text,
  transaction_type text,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  destination_account text,
  user_id uuid,
  recurring_expense_id uuid,
  external_id text,
  source_ref text,
  source_hash text,
  locked_at timestamptz
);

create table books.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid,
  account_id uuid,
  amount numeric,
  is_debit boolean,
  memo text,
  created_at timestamptz default now(),
  reconciled boolean default false,
  reconciliation_session_id uuid
);

create table books.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_type text,
  account_subtype text,
  balance numeric,
  is_active boolean default true
);

grant select on books.transactions, books.transaction_splits, books.accounts
  to authenticated;

-- One member-only policy per table, exactly the live shape.
alter table books.transactions enable row level security;
alter table books.transaction_splits enable row level security;
alter table books.accounts enable row level security;

create policy transactions_member_all on books.transactions
  for all to authenticated using (books.is_member());

create policy transaction_splits_member_all on books.transaction_splits
  for all to authenticated using (books.is_member());

create policy accounts_member_all on books.accounts
  for all to authenticated using (books.is_member());
