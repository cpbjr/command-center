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
  updated_at timestamptz default now(),
  -- Columns the live wpa_businesses_with_score view selects (live shape,
  -- added for the security_invoker migration).
  address text,
  phone text,
  website_url text,
  gbp_categories jsonb,
  search_query text,
  discovered_at timestamptz,
  discovery_rank integer,
  rank_total_candidates integer,
  google_maps_uri text,
  business_status text,
  rating numeric,
  user_rating_count integer,
  raw_data jsonb,
  notes text,
  folder_path text,
  gbp_primary_type text,
  closed_date text,
  contract_value numeric,
  dropped_reason text,
  stage_changed_at timestamptz,
  summary text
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

-- Live shape for the D5 today widgets. Columns and status values as read from
-- src/lib/database.types.ts and the app's task code (use-tasks.ts): the status
-- check allows todo, in_progress, blocked, review and done. updated_at is the
-- column the review inbox reads; the app bumps it, there is no trigger here.
create table wpa.wpa_tasks (
  id serial primary key,
  title text not null,
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'blocked', 'review', 'done')),
  due_date date,
  business_id text references wpa.wpa_businesses(id),
  contract_id int references wpa.wpa_contracts(id),
  is_template boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table books.members (
  user_id uuid primary key,
  role text,
  created_at timestamptz default now()
);

-- Live access shape: every signed-in user gets full access to the wpa tables.
revoke all on schema wpa, books from public;
grant usage on schema wpa, books to authenticated;
grant all on wpa.wpa_businesses, wpa.wpa_activity, wpa.wpa_contracts, wpa.wpa_tasks to authenticated;
grant usage, select on all sequences in schema wpa to authenticated;
grant execute on function wpa.set_updated_at() to authenticated;

alter table wpa.wpa_businesses enable row level security;
alter table wpa.wpa_activity enable row level security;
alter table wpa.wpa_contracts enable row level security;
alter table wpa.wpa_tasks enable row level security;

create policy authenticated_full_access on wpa.wpa_businesses
  for all to authenticated using (true) with check (true);

create policy authenticated_full_access on wpa.wpa_activity
  for all to authenticated using (true) with check (true);

create policy authenticated_full_access on wpa.wpa_contracts
  for all to authenticated using (true) with check (true);

create policy authenticated_full_access on wpa.wpa_tasks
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

-- Live business tables D4b reads. Columns as read from the books app source
-- (smallbiz-books migrations, applied to this project on 2026-11-25).
-- invoices.status is checked against the live values: draft, sent, paid,
-- overdue, cancelled. work_hours has no hours column: hours are the interval
-- between start_time and end_time.
create table books.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text not null,
  email text,
  phone text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table books.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  invoice_number text not null,
  client_id uuid references books.clients(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'paid', 'overdue', 'cancelled')),
  issue_date date not null default current_date,
  due_date date,
  subtotal numeric(12,2) not null default 0,
  tax_rate numeric(5,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  notes text,
  transaction_id uuid,
  payment_transaction_id uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table books.work_hours (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  work_date date not null,
  start_time timestamptz not null,
  end_time timestamptz,
  hourly_rate numeric(6,2) not null default 0 check (hourly_rate >= 0),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

grant select on books.clients, books.invoices, books.work_hours to authenticated;

-- One member-only policy per table, exactly the live shape.
alter table books.clients enable row level security;
alter table books.invoices enable row level security;
alter table books.work_hours enable row level security;

create policy clients_member_all on books.clients
  for all to authenticated using (books.is_member());

create policy invoices_member_all on books.invoices
  for all to authenticated using (books.is_member());

create policy work_hours_member_all on books.work_hours
  for all to authenticated using (books.is_member());

-- ---------------------------------------------------------------------------
-- Live shape for the two exposed wpa views (security_definer_view lints).
-- They are created exactly as they exist on the live project today: plain
-- views (SECURITY DEFINER by default, reloptions null), grants to
-- authenticated and service_role only. The 20261206094500 migration flips
-- them to security_invoker, and 11_assert_security_invoker.sql proves it.
-- ---------------------------------------------------------------------------

create table wpa.wpa_audits (
  id bigint generated by default as identity primary key,
  business_id text not null,
  score integer,
  audited_at timestamptz not null default now()
);

create table wpa.wpa_winnow_decisions (
  id bigint generated by default as identity primary key,
  business_id text not null,
  run_id text not null,
  winnow_score integer not null,
  decision text not null,
  haiku_decision text,
  outcome_actual text,
  override_by_human boolean not null default false
);

create view wpa.wpa_businesses_with_score as
select b.id,
       b.name,
       b.address,
       b.phone,
       b.website_url,
       b.gbp_categories,
       b.search_query,
       b.discovered_at,
       b.discovery_rank,
       b.rank_total_candidates,
       b.google_maps_uri,
       b.business_status,
       b.rating,
       b.user_rating_count,
       b.raw_data,
       b.created_at,
       b.updated_at,
       b.notes,
       b.folder_path,
       b.gbp_primary_type,
       b.lead_source,
       b.closed_date,
       b.contract_value,
       b.lifecycle_stage,
       b.dropped_reason,
       a.score as latest_score
from wpa.wpa_businesses b
left join lateral (
  select wpa_audits.score
  from wpa.wpa_audits
  where wpa_audits.business_id = b.id
  order by wpa_audits.audited_at desc
  limit 1
) a on true;

create view wpa.winnow_performance as
select case
         when winnow_score >= 55 then 'auto-identified (>=55)'
         when winnow_score >= 25 then 'middle-band (25-54)'
         else 'skip/closed (<25)'
       end as score_band,
       decision,
       haiku_decision,
       count(*) as total_decisions,
       count(outcome_actual) as with_outcome,
       count(case when outcome_actual = any (array['CONTACTED', 'REPLIED', 'CLOSED-WON'])
                  then 1 else null end) as converted,
       count(case when override_by_human then 1 else null end) as human_overrides,
       round((100.0 * count(case when outcome_actual = any (array['CONTACTED', 'REPLIED', 'CLOSED-WON'])
                                  then 1 else null end))
             / nullif(count(outcome_actual), 0), 1) as conversion_rate_pct
from wpa.wpa_winnow_decisions
group by 1, decision, haiku_decision
order by 1, decision;

grant select on wpa.wpa_businesses_with_score, wpa.winnow_performance
  to authenticated, service_role;
