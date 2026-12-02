-- Dashboard D0a: additive schema, access rules, stage history, widget registry.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
-- No security-definer function here touches a books table.

begin;

-- 1. appointment dates on activity
alter table wpa.wpa_activity
  add column if not exists scheduled_for timestamptz;

-- 1b. the live check on activity type must allow appointment.
-- Additive value only. Drop then add keeps this safe to apply twice.
alter table wpa.wpa_activity
  drop constraint if exists wpa_activity_type_check;

alter table wpa.wpa_activity
  add constraint wpa_activity_type_check
  check (type = any (array['call', 'email', 'meeting', 'text', 'action', 'note', 'stage_change', 'appointment']));

-- 2. pipeline value and last stage change on businesses
alter table wpa.wpa_businesses
  add column if not exists est_monthly_value numeric,
  add column if not exists stage_changed_at timestamptz;

-- 3. stage history
create table if not exists wpa.wpa_stage_history (
  id bigserial primary key,
  business_id text not null references wpa.wpa_businesses(id) on delete cascade,
  from_stage text,
  to_stage text not null,
  changed_at timestamptz not null default now(),
  actor text,
  source_activity_id int unique
);

alter table wpa.wpa_stage_history enable row level security;

drop policy if exists authenticated_read on wpa.wpa_stage_history;
create policy authenticated_read on wpa.wpa_stage_history
  for select to authenticated using (true);

-- 4. trigger: every lifecycle_stage change is recorded, whoever writes it
create or replace function wpa.log_stage_change()
returns trigger
language plpgsql
security definer
set search_path = wpa, pg_temp
as $$
begin
  new.stage_changed_at := now();
  insert into wpa.wpa_stage_history
    (business_id, from_stage, to_stage, changed_at, actor)
  values
    (new.id,
     old.lifecycle_stage::text,
     new.lifecycle_stage::text,
     now(),
     nullif(current_setting('wpa.actor', true), ''));
  return new;
end;
$$;

revoke all on function wpa.log_stage_change() from public;

drop trigger if exists trg_z_stage_history on wpa.wpa_businesses;
create trigger trg_z_stage_history
  before update of lifecycle_stage on wpa.wpa_businesses
  for each row
  when (old.lifecycle_stage is distinct from new.lifecycle_stage)
  execute function wpa.log_stage_change();

-- 5. one-time backfill from the old stage_change activities.
-- Only the six real stages are taken. The old word "prospect" is skipped.
insert into wpa.wpa_stage_history
  (business_id, from_stage, to_stage, changed_at, actor, source_activity_id)
select a.business_id,
       null,
       m.stage,
       coalesce(a.occurred_at, a.created_at, now()),
       a.actor,
       a.id
from wpa.wpa_activity a
join wpa.wpa_businesses b on b.id = a.business_id
cross join lateral (
  select (regexp_match(a.summary, '^Stage moved to (\w+)$'))[1] as word
) w
cross join lateral (
  select case
           when w.word = any (enum_range(null::wpa.lifecycle_stage)::text[])
             then w.word
         end as stage
) m
where a.type = 'stage_change'
  and m.stage is not null
on conflict (source_activity_id) do nothing;

-- 6. widget registry, one row per widget
create table if not exists wpa.dashboard_widget_catalog (
  widget_key text primary key,
  title text not null,
  size text not null default 'medium',
  source text not null,
  agent_description text not null,
  requires_books boolean not null default false
);

alter table wpa.dashboard_widget_catalog enable row level security;

drop policy if exists dashboard_widget_catalog_read on wpa.dashboard_widget_catalog;
create policy dashboard_widget_catalog_read on wpa.dashboard_widget_catalog
  for select to authenticated using (true);

insert into wpa.dashboard_widget_catalog
  (widget_key, title, size, source, agent_description, requires_books)
values
  ('stage_board', 'Stage board', 'large', 'wpa.v_stage_board',
   'Companies grouped by lifecycle stage, with a count for each stage.', false),
  ('stage_movement', 'Stage movement', 'medium', 'wpa.f_stage_movement',
   'Companies that changed stage inside the chosen date range, newest first.', false),
  ('quiet_leads', 'Quiet leads', 'medium', 'wpa.f_quiet_leads',
   'Leads and prospects with no call, email or text in the chosen number of days.', false),
  ('weekly_outreach', 'Weekly outreach', 'medium', 'wpa.f_weekly_outreach',
   'First touches and total touches per week, against the weekly first-touch target.', false),
  ('appointments', 'Appointments booked', 'medium', 'wpa.f_appointments',
   'Appointments booked per week, against the weekly appointment target.', false),
  ('lead_sources', 'Lead sources', 'medium', 'wpa.v_lead_sources',
   'How many companies came from each lead source and how many became clients.', false),
  ('sales_cycle', 'Sales cycle', 'medium', 'wpa.v_sales_cycle',
   'Average days from first touch to appointment and from first touch to client.', false),
  ('pipeline_value', 'Pipeline value', 'medium', 'wpa.v_pipeline_value',
   'Estimated monthly value of open leads and prospects, summed by stage.', false),
  ('pnl', 'Profit and loss', 'large', 'wpa.v_pnl',
   'Monthly cash-basis revenue minus expenses, with owner-paid costs shown as owed to Christopher.', true),
  ('expenses', 'Expenses', 'medium', 'wpa.v_expenses',
   'Expenses by month and category, newest month first.', true),
  ('mrr', 'Monthly recurring revenue', 'medium', 'wpa.v_mrr',
   'The sum of monthly revenue on active contracts.', false),
  ('cash_runway', 'Cash and runway', 'medium', 'wpa.v_cash_runway',
   'Business checking cash, trailing three-month burn, and how many months of runway that buys.', true),
  ('revenue_by_client', 'Revenue by client', 'medium', 'wpa.v_revenue_by_client',
   'Revenue collected from each client, largest first.', true),
  ('hourly_rate', 'Hourly rate', 'medium', 'wpa.v_hourly_rate',
   'Effective revenue per logged work hour, blank when there is no revenue or no hours.', true),
  ('overdue_invoices', 'Overdue invoices', 'medium', 'wpa.v_overdue_invoices',
   'Invoices past their due date, with the amount and the days overdue.', true),
  ('today_tasks', 'Today''s tasks', 'medium', 'wpa.v_today_tasks',
   'Tasks that are due today or already overdue.', false),
  ('review_inbox', 'Review inbox', 'medium', 'wpa.v_review_inbox',
   'Tasks waiting in review for a decision.', false),
  ('bob_activity', 'Bob activity', 'medium', 'wpa.v_bob_activity',
   'The most recent actions Bob recorded in the task log.', false)
on conflict (widget_key) do update set
  title = excluded.title,
  size = excluded.size,
  source = excluded.source,
  agent_description = excluded.agent_description,
  requires_books = excluded.requires_books;

-- 7. weekly targets
create table if not exists wpa.dashboard_targets (
  key text primary key,
  value numeric not null
);

alter table wpa.dashboard_targets enable row level security;

insert into wpa.dashboard_targets (key, value) values
  ('weekly_first_touches', 20),
  ('weekly_appointments', 3)
on conflict (key) do nothing;

-- 8. per-user widget layout
create table if not exists wpa.dashboard_widgets (
  user_id uuid not null default auth.uid(),
  widget_key text not null references wpa.dashboard_widget_catalog(widget_key),
  state text not null check (state in ('shown', 'hidden', 'removed')),
  position int not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, widget_key)
);

alter table wpa.dashboard_widgets enable row level security;

-- 9. access helpers. Both are security invoker, so row security still decides.
create or replace function books.can_read()
returns boolean
language sql
stable
security invoker
as $$
  select exists (
    select 1 from books.members where user_id = auth.uid()
  );
$$;

revoke all on function books.can_read() from public;
grant execute on function books.can_read() to authenticated;

create or replace function wpa.is_owner()
returns boolean
language sql
stable
security invoker
as $$
  select books.can_read();
$$;

revoke all on function wpa.is_owner() from public;
grant execute on function wpa.is_owner() to authenticated;

-- 10. policies and grants
drop policy if exists dashboard_targets_owner_write on wpa.dashboard_targets;
create policy dashboard_targets_owner_write on wpa.dashboard_targets
  for all to authenticated
  using (wpa.is_owner())
  with check (wpa.is_owner());

drop policy if exists dashboard_targets_read on wpa.dashboard_targets;
create policy dashboard_targets_read on wpa.dashboard_targets
  for select to authenticated using (true);

drop policy if exists dashboard_widgets_own_row on wpa.dashboard_widgets;
create policy dashboard_widgets_own_row on wpa.dashboard_widgets
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant usage on schema wpa to authenticated;
grant usage on schema books to authenticated;

grant select on wpa.wpa_stage_history to authenticated;
grant select on wpa.dashboard_widget_catalog to authenticated;
grant select on wpa.dashboard_targets to authenticated;
grant insert, update, delete on wpa.dashboard_targets to authenticated;
grant select, insert, update, delete on wpa.dashboard_widgets to authenticated;

revoke all on wpa.wpa_stage_history from anon;
revoke all on wpa.dashboard_widget_catalog from anon;
revoke all on wpa.dashboard_targets from anon;
revoke all on wpa.dashboard_widgets from anon;
revoke all on function books.can_read() from anon;
revoke all on function wpa.is_owner() from anon;

commit;
