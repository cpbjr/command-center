-- Dashboard D4b checks: cash and runway, revenue by client, hourly rate and
-- overdue invoices. Closed list. One named check each.
--
-- This file must fail before 20261202300000_d4b_money_widgets_2.sql applies
-- (L1 reads wpa.v_cash_runway, which does not exist yet), and pass twice after
-- it.
--
-- The whole file runs in one transaction and rolls back at the end, so the
-- fixtures never leak into another run. It empties the books tables inside
-- that transaction, because the views aggregate every row: the earlier cards'
-- fixtures must not drift the expected numbers. The rollback puts them back.
--
-- Fixtures use dates relative to today in America/Denver, so the trailing
-- three-month burn window and "past due" are the same on any run day.
--
--   accounts   Business Checking 5000, Business Revenue, Owed to Christopher,
--              Software, Office
--   clients    A Dog Zen Salon
--   expenses   last month Software 120, two months ago Office 80,
--              three months ago Software 999 (outside the window, ignored)
--   revenue    client payment 1000 (credit on Business Revenue, linked from a
--              paid invoice), unlinked income 500 (counts as revenue, no client)
--   work       two closed rows of 2.0 and 1.5 hours, one open row (no end)
--   invoices   INV-000001 sent, due 40 days ago, 300
--              INV-000002 stored 'overdue', due 10 days ago, 150
--              INV-000003 paid, due 60 days ago, 1000, payment link set
--              INV-000004 draft, due 5 days ago, 999 (not sent, ignored)
--              INV-000005 cancelled, due 20 days ago, 888 (ignored)
--              INV-000006 sent, due in 5 days, 777 (not past due, ignored)
--
-- Expected: cash 5000, burn 200, runway 25 months, revenue by client
-- A Dog Zen Salon 1000, hourly revenue 1500 over 3.5 hours = 428.57,
-- two overdue invoices oldest first (40 and 10 days).

\set ON_ERROR_STOP on
set client_min_messages to warning;

begin;

-- ------------------------------------------------------------ fixtures
-- Only runs when the four views exist. Missing views mean the red run: leave
-- the data alone and let L1 fail on the missing view.

reset role;

do $$
declare
  v_today date := (now() at time zone 'America/Denver')::date;
  v_month_start date := date_trunc('month', (now() at time zone 'America/Denver')::date)::date;
begin
  if to_regclass('wpa.v_cash_runway') is null
     or to_regclass('wpa.v_revenue_by_client') is null
     or to_regclass('wpa.v_hourly_rate') is null
     or to_regclass('wpa.v_overdue_invoices') is null then
    return;
  end if;

  delete from books.invoices;
  delete from books.work_hours;
  delete from books.clients;
  delete from books.transaction_splits;
  delete from books.transactions;
  delete from books.accounts;
  delete from books.members where user_id = '22222222-2222-2222-2222-222222222222';

  insert into books.accounts (id, name, account_type, balance) values
    ('a0000000-0000-0000-0000-000000000001', 'Business Checking', 'asset', 5000),
    ('a0000000-0000-0000-0000-000000000002', 'Business Revenue', 'revenue', 0),
    ('a0000000-0000-0000-0000-000000000003', 'Owed to Christopher', 'liability', 0),
    ('a0000000-0000-0000-0000-000000000004', 'Software', 'expense', 0),
    ('a0000000-0000-0000-0000-000000000005', 'Office', 'expense', 0);

  insert into books.members (user_id, role)
  values ('11111111-1111-1111-1111-111111111111', 'owner')
  on conflict (user_id) do update set role = excluded.role;

  insert into books.clients (id, name) values
    ('c0000000-0000-0000-0000-000000000001', 'A Dog Zen Salon');

  insert into books.transactions (id, "date", description, transaction_type) values
    ('70000000-0000-0000-0000-000000000001',
     (v_month_start - interval '1 month' + interval '4 days')::date,
     'Burn last month', 'owner_paid_expense'),
    ('70000000-0000-0000-0000-000000000002',
     (v_month_start - interval '2 months' + interval '6 days')::date,
     'Burn two months ago', 'owner_paid_expense'),
    ('70000000-0000-0000-0000-000000000003',
     (v_month_start - interval '3 months' + interval '8 days')::date,
     'Burn outside window', 'owner_paid_expense'),
    ('70000000-0000-0000-0000-000000000004',
     (v_month_start - interval '4 months' + interval '10 days')::date,
     'Client payment', 'income'),
    ('70000000-0000-0000-0000-000000000005',
     (v_month_start - interval '1 month' + interval '12 days')::date,
     'Unlinked revenue', 'income');

  insert into books.transaction_splits
    (transaction_id, account_id, amount, is_debit)
  values
    -- Last month: Software 120 and its liability credit.
    ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 120, true),
    ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 120, false),
    -- Two months ago: Office 80 and its liability credit.
    ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000005', 80, true),
    ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 80, false),
    -- Three months ago: Software 999, outside the burn window.
    ('70000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 999, true),
    ('70000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000003', 999, false),
    -- Client payment: revenue 1000 credited, checking debited.
    ('70000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 1000, false),
    ('70000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 1000, true),
    -- Unlinked income: revenue 500 credited, checking debited.
    ('70000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000002', 500, false),
    ('70000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 500, true);

  insert into books.invoices
    (id, invoice_number, client_id, status, issue_date, due_date, subtotal, total,
     transaction_id, payment_transaction_id)
  values
    ('d0000000-0000-0000-0000-000000000001', 'INV-000001', 'c0000000-0000-0000-0000-000000000001',
     'sent', v_today - 70, v_today - 40, 300, 300, null, null),
    ('d0000000-0000-0000-0000-000000000002', 'INV-000002', 'c0000000-0000-0000-0000-000000000001',
     'overdue', v_today - 40, v_today - 10, 150, 150, null, null),
    ('d0000000-0000-0000-0000-000000000003', 'INV-000003', 'c0000000-0000-0000-0000-000000000001',
     'paid', v_today - 90, v_today - 60, 1000, 1000, null,
     '70000000-0000-0000-0000-000000000004'),
    ('d0000000-0000-0000-0000-000000000004', 'INV-000004', 'c0000000-0000-0000-0000-000000000001',
     'draft', v_today - 35, v_today - 5, 999, 999, null, null),
    ('d0000000-0000-0000-0000-000000000005', 'INV-000005', 'c0000000-0000-0000-0000-000000000001',
     'cancelled', v_today - 50, v_today - 20, 888, 888, null, null),
    ('d0000000-0000-0000-0000-000000000006', 'INV-000006', 'c0000000-0000-0000-0000-000000000001',
     'sent', v_today - 5, v_today + 5, 777, 777, null, null);

  insert into books.work_hours (id, work_date, start_time, end_time, hourly_rate) values
    ('e0000000-0000-0000-0000-000000000001', v_today - 3,
     (v_today - 3)::timestamp + time '09:00', (v_today - 3)::timestamp + time '11:00', 100),
    ('e0000000-0000-0000-0000-000000000002', v_today - 2,
     (v_today - 2)::timestamp + time '09:00', (v_today - 2)::timestamp + time '10:30', 100),
    ('e0000000-0000-0000-0000-000000000003', v_today - 1,
     (v_today - 1)::timestamp + time '09:00', null, 100);
end $$;

-- ------------------------------------------------------------------- L1
-- One row: the Business Checking balance, the trailing three-month burn and
-- the runway in months.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_cash numeric;
  v_burn numeric;
  v_runway numeric;
begin
  select count(*) into v_rows from wpa.v_cash_runway;
  if v_rows <> 1 then
    raise exception 'L1: % cash rows, expected 1', v_rows;
  end if;

  select cash, burn_3mo, runway_months
    into v_cash, v_burn, v_runway
  from wpa.v_cash_runway;

  if v_cash is distinct from 5000 then
    raise exception 'L1: cash read as %, expected 5000', v_cash;
  end if;
  if v_burn is distinct from 200 then
    raise exception 'L1: burn_3mo read as %, expected 200 (120 + 80 in the window)', v_burn;
  end if;
  if v_runway is distinct from 25 then
    raise exception 'L1: runway_months read as %, expected 25', v_runway;
  end if;
end $$;
\echo ok: L1

-- ------------------------------------------------------------------- L2
-- Cash at 0 has no runway: the view returns null, never a divide by zero.

reset role;
update books.accounts set balance = 0
  where id = 'a0000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cash numeric;
  v_burn numeric;
  v_runway numeric;
begin
  select cash, burn_3mo, runway_months
    into v_cash, v_burn, v_runway
  from wpa.v_cash_runway;

  if v_cash is distinct from 0 then
    raise exception 'L2: cash read as %, expected 0', v_cash;
  end if;
  if v_burn is distinct from 200 then
    raise exception 'L2: burn_3mo read as %, expected 200', v_burn;
  end if;
  if v_runway is not null then
    raise exception 'L2: runway read as %, expected null when cash is 0', v_runway;
  end if;
end $$;
\echo ok: L2

-- ------------------------------------------------------------------- L3
-- Burn at 0 has no runway: the view returns null, never a divide by zero.
-- The two in-window expense transactions are moved back one month, then put
-- back for the checks that follow.

reset role;
update books.accounts set balance = 5000
  where id = 'a0000000-0000-0000-0000-000000000001';
update books.transactions
  set "date" = (date_trunc('month', (now() at time zone 'America/Denver')::date)
                - interval '4 months')::date
  where id in ('70000000-0000-0000-0000-000000000001',
               '70000000-0000-0000-0000-000000000002');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cash numeric;
  v_burn numeric;
  v_runway numeric;
begin
  select cash, burn_3mo, runway_months
    into v_cash, v_burn, v_runway
  from wpa.v_cash_runway;

  if v_cash is distinct from 5000 then
    raise exception 'L3: cash read as %, expected 5000', v_cash;
  end if;
  if v_burn is distinct from 0 then
    raise exception 'L3: burn_3mo read as %, expected 0 with no in-window expenses', v_burn;
  end if;
  if v_runway is not null then
    raise exception 'L3: runway read as %, expected null when burn is 0', v_runway;
  end if;
end $$;
\echo ok: L3

reset role;
update books.transactions
  set "date" = (date_trunc('month', (now() at time zone 'America/Denver')::date)
                - interval '1 month' + interval '4 days')::date
  where id = '70000000-0000-0000-0000-000000000001';
update books.transactions
  set "date" = (date_trunc('month', (now() at time zone 'America/Denver')::date)
                - interval '2 months' + interval '6 days')::date
  where id = '70000000-0000-0000-0000-000000000002';

-- ------------------------------------------------------------------- L4
-- Revenue by client: only the revenue credited by the client's paid invoice,
-- grouped under the client name. The unlinked 500 has no client and is absent.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_name text;
  v_revenue numeric;
begin
  select count(*) into v_rows from wpa.v_revenue_by_client;
  if v_rows <> 1 then
    raise exception 'L4: % revenue-by-client rows, expected 1', v_rows;
  end if;

  select client_name, revenue
    into v_name, v_revenue
  from wpa.v_revenue_by_client;

  if v_name is distinct from 'A Dog Zen Salon' then
    raise exception 'L4: client_name read as %, expected A Dog Zen Salon', v_name;
  end if;
  if v_revenue is distinct from 1000 then
    raise exception 'L4: revenue read as %, expected 1000 from the paid invoice', v_revenue;
  end if;
end $$;
\echo ok: L4

-- ------------------------------------------------------------------- L5
-- Hourly rate: all-time cash-basis revenue over all-time closed work hours.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_revenue numeric;
  v_hours numeric;
  v_rate numeric;
begin
  select count(*) into v_rows from wpa.v_hourly_rate;
  if v_rows <> 1 then
    raise exception 'L5: % hourly rows, expected 1', v_rows;
  end if;

  select revenue, hours, hourly_rate
    into v_revenue, v_hours, v_rate
  from wpa.v_hourly_rate;

  if v_revenue is distinct from 1500 then
    raise exception 'L5: revenue read as %, expected 1500 (1000 linked + 500 unlinked)', v_revenue;
  end if;
  if v_hours is distinct from 3.5 then
    raise exception 'L5: hours read as %, expected 3.5 closed hours', v_hours;
  end if;
  if round(v_rate, 2) is distinct from 428.57 then
    raise exception 'L5: hourly_rate read as %, expected 428.57', v_rate;
  end if;
end $$;
\echo ok: L5

-- ------------------------------------------------------------------- L6
-- No logged hours means no hourly rate: null, not a divide by zero. This
-- leaves work_hours empty; no later check reads it.

reset role;
delete from books.work_hours;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_revenue numeric;
  v_hours numeric;
  v_rate numeric;
begin
  select revenue, hours, hourly_rate
    into v_revenue, v_hours, v_rate
  from wpa.v_hourly_rate;

  if v_revenue is distinct from 1500 then
    raise exception 'L6: revenue read as %, expected 1500', v_revenue;
  end if;
  if v_hours is distinct from 0 then
    raise exception 'L6: hours read as %, expected 0', v_hours;
  end if;
  if v_rate is not null then
    raise exception 'L6: hourly_rate read as %, expected null with no hours', v_rate;
  end if;
end $$;
\echo ok: L6

-- ------------------------------------------------------------------- L7
-- Overdue invoices: the two unpaid past-due invoices, oldest due date first,
-- with the client name, total and days overdue. Paid, draft, cancelled and
-- not-yet-due invoices are absent.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_numbers text[];
  v_names text[];
  v_totals numeric[];
  v_days int[];
begin
  select count(*) into v_rows from wpa.v_overdue_invoices;
  if v_rows <> 2 then
    raise exception 'L7: % overdue rows, expected 2', v_rows;
  end if;

  select array_agg(invoice_number order by due_date, invoice_number),
         array_agg(client_name order by due_date, invoice_number),
         array_agg(total order by due_date, invoice_number),
         array_agg(days_overdue order by due_date, invoice_number)
    into v_numbers, v_names, v_totals, v_days
  from wpa.v_overdue_invoices;

  if v_numbers is distinct from array['INV-000001', 'INV-000002'] then
    raise exception 'L7: invoices read as %, expected oldest first', v_numbers;
  end if;
  if v_names is distinct from array['A Dog Zen Salon', 'A Dog Zen Salon'] then
    raise exception 'L7: client names read as %', v_names;
  end if;
  if v_totals is distinct from array[300, 150]::numeric[] then
    raise exception 'L7: totals read as %, expected {300,150}', v_totals;
  end if;
  if v_days is distinct from array[40, 10] then
    raise exception 'L7: days overdue read as %, expected {40,10}', v_days;
  end if;
end $$;
\echo ok: L7

-- ------------------------------------------------------------------- L8
-- A signed-in user who is not a books member reads zero rows from all four
-- views. A non-member must get no data, never zeros that look like data.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_cash int;
  v_revenue int;
  v_hourly int;
  v_overdue int;
begin
  select count(*) into v_cash from wpa.v_cash_runway;
  if v_cash <> 0 then
    raise exception 'L8: non-member read % cash rows, expected 0', v_cash;
  end if;

  select count(*) into v_revenue from wpa.v_revenue_by_client;
  if v_revenue <> 0 then
    raise exception 'L8: non-member read % revenue-by-client rows, expected 0', v_revenue;
  end if;

  select count(*) into v_hourly from wpa.v_hourly_rate;
  if v_hourly <> 0 then
    raise exception 'L8: non-member read % hourly rows, expected 0', v_hourly;
  end if;

  select count(*) into v_overdue from wpa.v_overdue_invoices;
  if v_overdue <> 0 then
    raise exception 'L8: non-member read % overdue rows, expected 0', v_overdue;
  end if;
end $$;
\echo ok: L8

-- ------------------------------------------------------------------- L9
-- anon is refused on all four views.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
declare
  v_view text;
begin
  foreach v_view in array array[
    'wpa.v_cash_runway',
    'wpa.v_revenue_by_client',
    'wpa.v_hourly_rate',
    'wpa.v_overdue_invoices'
  ] loop
    begin
      execute format('select 1 from %s limit 1', v_view);
      raise exception 'L9: anon read %', v_view;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
end $$;
\echo ok: L9

-- ------------------------------------------------------------------- L10
-- Object shape survives a second apply: exactly four views, all security
-- invoker, authenticated selects, anon does not.

reset role;

do $$
declare
  v_total int;
  v_not_invoker int;
  v_view text;
begin
  select count(*),
         count(*) filter (
           where not coalesce(c.reloptions @> array['security_invoker=true'], false)
         )
    into v_total, v_not_invoker
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'wpa'
    and c.relkind = 'v'
    and c.relname in ('v_cash_runway', 'v_revenue_by_client', 'v_hourly_rate', 'v_overdue_invoices');

  if v_total <> 4 then
    raise exception 'L10: expected 4 money views, found %', v_total;
  end if;
  if v_not_invoker <> 0 then
    raise exception 'L10: % money view(s) are not security invoker', v_not_invoker;
  end if;

  foreach v_view in array array[
    'wpa.v_cash_runway',
    'wpa.v_revenue_by_client',
    'wpa.v_hourly_rate',
    'wpa.v_overdue_invoices'
  ] loop
    if not has_table_privilege('authenticated', v_view, 'select') then
      raise exception 'L10: authenticated cannot select %', v_view;
    end if;
    if has_table_privilege('anon', v_view, 'select') then
      raise exception 'L10: anon can select %', v_view;
    end if;
  end loop;
end $$;
\echo ok: L10

rollback;
