-- Dashboard D4a checks: P/L, expenses and MRR.
-- Closed list. One named check each.
--
-- This file must fail before 20261202220000_d4a_money_widgets.sql applies
-- (K1 reads wpa.v_pnl, which does not exist yet), and pass twice after it.
--
-- The whole file runs in one transaction and rolls back at the end, so the
-- fixtures never leak into another run. It empties the books tables and
-- wpa_contracts inside that transaction, because the views aggregate every
-- row: the earlier cards' fixtures must not drift the expected numbers. The
-- rollback puts them back.
--
-- Fixtures use fixed 2026 months. books.members has user A as a member and no
-- user B, so row security decides what each sees. Every owner_paid_expense is
-- balanced: a debit on an expense account and a credit on the liability
-- account "Owed to Christopher". Revenue is a credit on the revenue account
-- with a balancing debit on the asset account.
--
--   2026-01  Software 100, Office 50   revenue 400
--   2026-02  Software 200              revenue 100
--   2026-03  Office 75                 no revenue
--
-- P/L by month:   Mar {0, 75, -75, 75}, Feb {100, 200, -100, 200},
--                 Jan {400, 150, 250, 150}  (revenue, expenses, net, owed)
-- Expenses:       Mar Office 75
--                 Feb Software 200
--                 Jan Office 50, Software 100
--
-- Contracts: active 500 + active 250, churned 900. MRR must be 750.

\set ON_ERROR_STOP on
set client_min_messages to warning;

begin;

-- ------------------------------------------------------------ fixtures
-- Only runs when the three views exist. Missing views mean the red run: leave
-- the data alone and let K1 fail on the missing view.

reset role;

do $$
begin
  if to_regclass('wpa.v_pnl') is null
     or to_regclass('wpa.v_expenses') is null
     or to_regclass('wpa.v_mrr') is null then
    return;
  end if;

  delete from books.transaction_splits;
  delete from books.transactions;
  delete from books.accounts;
  delete from wpa.wpa_contracts;
  delete from books.members where user_id = '22222222-2222-2222-2222-222222222222';

  insert into books.accounts (id, name, account_type) values
    ('a0000000-0000-0000-0000-000000000001', 'Business Checking', 'asset'),
    ('a0000000-0000-0000-0000-000000000002', 'Business Revenue', 'revenue'),
    ('a0000000-0000-0000-0000-000000000003', 'Owed to Christopher', 'liability'),
    ('a0000000-0000-0000-0000-000000000004', 'Software', 'expense'),
    ('a0000000-0000-0000-0000-000000000005', 'Office', 'expense');

  insert into books.members (user_id, role)
  values ('11111111-1111-1111-1111-111111111111', 'owner')
  on conflict (user_id) do update set role = excluded.role;

  insert into books.transactions (id, "date", description, transaction_type) values
    ('b0000000-0000-0000-0000-000000000001', date '2026-01-15', 'Jan software', 'owner_paid_expense'),
    ('b0000000-0000-0000-0000-000000000002', date '2026-01-20', 'Jan office',   'owner_paid_expense'),
    ('b0000000-0000-0000-0000-000000000003', date '2026-01-25', 'Jan revenue',  'revenue'),
    ('b0000000-0000-0000-0000-000000000004', date '2026-02-10', 'Feb software', 'owner_paid_expense'),
    ('b0000000-0000-0000-0000-000000000005', date '2026-02-28', 'Feb revenue',  'revenue'),
    ('b0000000-0000-0000-0000-000000000006', date '2026-03-05', 'Mar office',   'owner_paid_expense');

  insert into books.transaction_splits
    (transaction_id, account_id, amount, is_debit)
  values
    -- Jan: Software 100 and its liability credit, Office 50 and its credit,
    -- revenue 400 credited with a balancing asset debit.
    ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 100, true),
    ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 100, false),
    ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000005',  50, true),
    ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003',  50, false),
    ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 400, false),
    ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 400, true),
    -- Feb: Software 200 and its credit, revenue 100 and its balancing debit.
    ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000004', 200, true),
    ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000003', 200, false),
    ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000002', 100, false),
    ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 100, true),
    -- Mar: Office 75 and its credit.
    ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000005',  75, true),
    ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000003',  75, false);

  insert into wpa.wpa_contracts (id, business_id, monthly_revenue, status) values
    (9001, 'dash-money-active-1',  500, 'active'),
    (9002, 'dash-money-active-2',  250, 'active'),
    (9003, 'dash-money-churned-1', 900, 'churned');
end $$;

-- ------------------------------------------------------------------- K1
-- A member sees one P/L row per month with activity, newest first, and the
-- revenue, expenses, net and owner-paid figures match the hand sums.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_months date[];
  v_revenue numeric[];
  v_expenses numeric[];
  v_net numeric[];
  v_owed numeric[];
begin
  select count(*) into v_rows from wpa.v_pnl;
  if v_rows <> 3 then
    raise exception 'K1: % P/L rows, expected 3 months with activity', v_rows;
  end if;

  select array_agg(p.month), array_agg(p.revenue), array_agg(p.expenses),
         array_agg(p.net), array_agg(p.owed_to_owner)
    into v_months, v_revenue, v_expenses, v_net, v_owed
  from wpa.v_pnl p;

  if v_months is distinct from array[date '2026-03-01', date '2026-02-01', date '2026-01-01'] then
    raise exception 'K1: months read as %, expected newest first', v_months;
  end if;
  if v_revenue is distinct from array[0, 100, 400]::numeric[] then
    raise exception 'K1: revenue read as %, expected {0,100,400}', v_revenue;
  end if;
  if v_expenses is distinct from array[75, 200, 150]::numeric[] then
    raise exception 'K1: expenses read as %, expected {75,200,150}', v_expenses;
  end if;
  if v_net is distinct from array[-75, -100, 250]::numeric[] then
    raise exception 'K1: net read as %, expected {-75,-100,250}', v_net;
  end if;
  if v_owed is distinct from array[75, 200, 150]::numeric[] then
    raise exception 'K1: owed_to_owner read as %, expected {75,200,150}', v_owed;
  end if;
end $$;
\echo ok: K1

-- ------------------------------------------------------------------- K2
-- A member sees one row per month and expense account, newest month first and
-- categories in name order inside a month.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_months date[];
  v_categories text[];
  v_amounts numeric[];
begin
  select count(*) into v_rows from wpa.v_expenses;
  if v_rows <> 4 then
    raise exception 'K2: % expense rows, expected 4 month/category pairs', v_rows;
  end if;

  select array_agg(e.month), array_agg(e.category), array_agg(e.amount)
    into v_months, v_categories, v_amounts
  from wpa.v_expenses e;

  if v_months is distinct from
       array[date '2026-03-01', date '2026-02-01', date '2026-01-01', date '2026-01-01'] then
    raise exception 'K2: months read as %, expected newest first', v_months;
  end if;
  if v_categories is distinct from array['Office', 'Software', 'Office', 'Software'] then
    raise exception 'K2: categories read as %, expected Office/Software/Office/Software',
      v_categories;
  end if;
  if v_amounts is distinct from array[75, 200, 50, 100]::numeric[] then
    raise exception 'K2: amounts read as %, expected {75,200,50,100}', v_amounts;
  end if;
end $$;
\echo ok: K2

-- ------------------------------------------------------------------- K3
-- MRR is one row and sums only active contracts: 500 + 250, never the churned
-- 900.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_mrr numeric;
begin
  select count(*) into v_rows from wpa.v_mrr;
  if v_rows <> 1 then
    raise exception 'K3: % MRR rows, expected 1', v_rows;
  end if;

  select m.mrr into v_mrr from wpa.v_mrr m;
  if v_mrr is distinct from 750 then
    raise exception 'K3: MRR read as %, expected 750 from active contracts only', v_mrr;
  end if;
end $$;
\echo ok: K3

-- ------------------------------------------------------------------- K4
-- A signed-in user who is not a books member reads zero rows from the two
-- books views. MRR still reads wpa and still shows its number.
-- A non-member must get no data, never zeros that look like data.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_pnl int;
  v_expenses int;
  v_mrr numeric;
begin
  select count(*) into v_pnl from wpa.v_pnl;
  if v_pnl <> 0 then
    raise exception 'K4: non-member read % P/L rows, expected 0', v_pnl;
  end if;

  select count(*) into v_expenses from wpa.v_expenses;
  if v_expenses <> 0 then
    raise exception 'K4: non-member read % expense rows, expected 0', v_expenses;
  end if;

  select m.mrr into v_mrr from wpa.v_mrr m;
  if v_mrr is distinct from 750 then
    raise exception 'K4: non-member read MRR %, expected the wpa figure 750', v_mrr;
  end if;
end $$;
\echo ok: K4

-- ------------------------------------------------------------------- K5
-- anon is refused on all three views.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
begin
  begin
    perform count(*) from wpa.v_pnl;
    raise exception 'K5: anon read wpa.v_pnl';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.v_expenses;
    raise exception 'K5: anon read wpa.v_expenses';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.v_mrr;
    raise exception 'K5: anon read wpa.v_mrr';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: K5

-- ------------------------------------------------------------------- K6
-- Object shape survives a second apply: exactly three views, all security
-- invoker, authenticated selects, anon does not.

reset role;

do $$
declare
  v_total int;
  v_not_invoker int;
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
    and c.relname in ('v_pnl', 'v_expenses', 'v_mrr');

  if v_total <> 3 then
    raise exception 'K6: expected 3 money views, found %', v_total;
  end if;
  if v_not_invoker <> 0 then
    raise exception 'K6: % money view(s) are not security invoker', v_not_invoker;
  end if;

  if not has_table_privilege('authenticated', 'wpa.v_pnl', 'select') then
    raise exception 'K6: authenticated cannot select v_pnl';
  end if;
  if not has_table_privilege('authenticated', 'wpa.v_expenses', 'select') then
    raise exception 'K6: authenticated cannot select v_expenses';
  end if;
  if not has_table_privilege('authenticated', 'wpa.v_mrr', 'select') then
    raise exception 'K6: authenticated cannot select v_mrr';
  end if;
  if has_table_privilege('anon', 'wpa.v_pnl', 'select')
     or has_table_privilege('anon', 'wpa.v_expenses', 'select')
     or has_table_privilege('anon', 'wpa.v_mrr', 'select') then
    raise exception 'K6: anon can select a money view';
  end if;
end $$;
\echo ok: K6

rollback;
