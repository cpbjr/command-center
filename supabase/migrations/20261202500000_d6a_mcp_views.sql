-- Dashboard D6a: let the MCP read the two single-row money views.
--
-- The MCP runs on the service role. Row security is bypassed for it, so the
-- view-level `where books.can_read()` could only ever return no row to the
-- MCP: auth.uid() is null there, so can_read() is false even though the
-- service role can see the books tables.
--
-- Oscar's ruling: drop the view-level membership call. Members stay enforced by
-- row security on the books tables (both views are security_invoker), and the
-- MCP enforces the service role in tool code with the label gate.
--
-- To keep a non-member at zero rows, the single driving row now comes from
-- books.members, the same table can_read() reads. Row security on that table
-- shows a member only their own row, so:
--   a books member   reads one row
--   a non-member     reads no row (row security hides books.members)
--   the service role reads one row (it bypasses row security)
-- Nothing else changes: same output columns, same null rules, same grants.
-- This is the one non-additive change in D6a. Safe to apply twice.

begin;

-- 1. cash, burn and runway. One row for a books member, none for everyone else.
-- cash is the Business Checking balance; burn is debit splits on expense
-- accounts in the current calendar month and the two months before it; runway
-- is cash / burn, null when burn is 0 or cash is not above 0.
create or replace view wpa.v_cash_runway
with (security_invoker = true) as
select
  cash.balance::numeric as cash,
  coalesce(burn.amount, 0)::numeric as burn_3mo,
  case
    when cash.balance > 0 and coalesce(burn.amount, 0) > 0
      then (cash.balance / coalesce(burn.amount, 0))::numeric
    else null
  end as runway_months
from (select 1 from books.members limit 1) as one
left join lateral (
  select a.balance
  from books.accounts a
  where a.name = 'Business Checking'
  order by a.is_active desc nulls last
  limit 1
) as cash on true
left join lateral (
  select sum(s.amount) as amount
  from books.transactions t
  join books.transaction_splits s on s.transaction_id = t.id
  join books.accounts a on a.id = s.account_id
  where a.account_type = 'expense'
    and s.is_debit
    and t.date >= (date_trunc('month', (now() at time zone 'America/Denver')::date)
                   - interval '2 months')::date
    and t.date <= (now() at time zone 'America/Denver')::date
) as burn on true;

revoke all on wpa.v_cash_runway from public;
revoke all on wpa.v_cash_runway from anon;
grant select on wpa.v_cash_runway to authenticated;

-- 2. revenue per logged hour. One row for a books member, none for everyone
-- else. Revenue is all-time cash-basis revenue; hours are all-time closed
-- work_hours. Either at zero makes the rate null, never a divide by zero.
create or replace view wpa.v_hourly_rate
with (security_invoker = true) as
select
  coalesce(revenue.amount, 0)::numeric as revenue,
  coalesce(work.amount, 0)::numeric as hours,
  case
    when coalesce(revenue.amount, 0) > 0 and coalesce(work.amount, 0) > 0
      then (coalesce(revenue.amount, 0) / coalesce(work.amount, 0))::numeric
    else null
  end as hourly_rate
from (select 1 from books.members limit 1) as one
left join lateral (
  select sum(s.amount) as amount
  from books.transactions t
  join books.transaction_splits s on s.transaction_id = t.id
  join books.accounts a on a.id = s.account_id
  where a.account_type = 'revenue'
    and not s.is_debit
) as revenue on true
left join lateral (
  select sum(extract(epoch from (w.end_time - w.start_time)) / 3600.0) as amount
  from books.work_hours w
  where w.end_time is not null
) as work on true;

revoke all on wpa.v_hourly_rate from public;
revoke all on wpa.v_hourly_rate from anon;
grant select on wpa.v_hourly_rate to authenticated;

commit;
