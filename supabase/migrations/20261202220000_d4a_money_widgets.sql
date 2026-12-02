-- Dashboard D4a: money widget sources, part one.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
--
-- Three views:
--   wpa.v_pnl       one row per month with activity: revenue, expenses, net,
--                   and the owner-paid share shown as owed to Christopher
--   wpa.v_expenses  one row per month and expense account
--   wpa.v_mrr       one row: the sum of monthly_revenue on active contracts
--
-- All three are security_invoker, so the caller's own row security decides what
-- they read. A signed-in user who is not a books member reads zero rows from
-- v_pnl and v_expenses, never zeros that look like real data. v_mrr reads wpa
-- only, no books.
--
-- Posting semantics (verified on live rows):
--   an owner_paid_expense transaction has one DEBIT split on an expense account
--   and one CREDIT split (is_debit false) on the liability account "Owed to
--   Christopher", balanced. Revenue is a CREDIT split on a revenue account.
--   Expenses are DEBIT splits on expense accounts.
--
-- transactions.date is a date column. It already carries the Denver calendar
-- day, so its month is the America/Denver month without a timezone shift.

begin;

-- 1. profit and loss, cash basis, one row per month with activity.
-- revenue is the sum of credit (non-debit) splits on revenue accounts.
-- expenses is the sum of debit splits on expense accounts.
-- owed_to_owner is the expense-side debit of owner_paid_expense transactions,
-- which is the same money counted in expenses and also tracked as a liability.
-- The coalesce keeps each measure numeric, never null, for a month that has
-- activity of another kind.
create or replace view wpa.v_pnl
with (security_invoker = true) as
select
  date_trunc('month', t."date")::date as month,
  coalesce(sum(s.amount) filter (
    where a.account_type = 'revenue' and not s.is_debit
  ), 0)::numeric as revenue,
  coalesce(sum(s.amount) filter (
    where a.account_type = 'expense' and s.is_debit
  ), 0)::numeric as expenses,
  (
    coalesce(sum(s.amount) filter (
      where a.account_type = 'revenue' and not s.is_debit
    ), 0)
    - coalesce(sum(s.amount) filter (
      where a.account_type = 'expense' and s.is_debit
    ), 0)
  )::numeric as net,
  coalesce(sum(s.amount) filter (
    where a.account_type = 'expense'
      and s.is_debit
      and t.transaction_type = 'owner_paid_expense'
  ), 0)::numeric as owed_to_owner
from books.transactions t
join books.transaction_splits s on s.transaction_id = t.id
join books.accounts a on a.id = s.account_id
group by date_trunc('month', t."date")::date
order by date_trunc('month', t."date")::date desc;

revoke all on wpa.v_pnl from public;
revoke all on wpa.v_pnl from anon;
grant select on wpa.v_pnl to authenticated;

-- 2. expenses by month and category. A category is the expense account name.
-- Newest month first, then category name, so the card reads the largest window
-- at the top and every month in a stable order.
create or replace view wpa.v_expenses
with (security_invoker = true) as
select
  date_trunc('month', t."date")::date as month,
  a.name as category,
  sum(s.amount)::numeric as amount
from books.transactions t
join books.transaction_splits s on s.transaction_id = t.id
join books.accounts a on a.id = s.account_id
where a.account_type = 'expense'
  and s.is_debit
group by date_trunc('month', t."date")::date, a.name
order by date_trunc('month', t."date")::date desc, a.name asc;

revoke all on wpa.v_expenses from public;
revoke all on wpa.v_expenses from anon;
grant select on wpa.v_expenses to authenticated;

-- 3. MRR: the sum of monthly_revenue on active contracts. An aggregate with no
-- group by always returns one row, so an empty sum is a real 0, not null.
create or replace view wpa.v_mrr
with (security_invoker = true) as
select coalesce(sum(c.monthly_revenue), 0)::numeric as mrr
from wpa.wpa_contracts c
where c.status = 'active';

revoke all on wpa.v_mrr from public;
revoke all on wpa.v_mrr from anon;
grant select on wpa.v_mrr to authenticated;

commit;
