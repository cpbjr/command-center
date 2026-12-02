-- Dashboard D4b: money widget sources, part two.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
--
-- Four views:
--   wpa.v_cash_runway       one row: Business Checking cash, trailing three
--                           month expenses, and the runway in months
--   wpa.v_revenue_by_client one row per client with cash-basis revenue
--   wpa.v_hourly_rate       one row: all-time revenue, all-time work hours,
--                           and revenue per hour
--   wpa.v_overdue_invoices  one row per unpaid invoice past its due date
--
-- All four are security_invoker, so the caller's own row security decides what
-- they read. A signed-in user who is not a books member reads zero rows from
-- every one of them, never zeros that look like real data.
--
-- Definitions, fixed by the dashboard plan (v2 point 8):
--   cash   = books.accounts.balance where name is 'Business Checking'
--   burn   = debit splits on expense accounts in the current calendar month
--            and the two months before it, by transactions.date
--   runway = cash / burn, null when burn is 0 or cash is not above 0
--   revenue= credit splits on revenue accounts (the same measure as v_pnl)
--   hours  = the interval between start_time and end_time in books.work_hours;
--            an open entry (no end_time) has no hours yet
--   overdue= an invoice that was sent (or is marked overdue) and whose due_date
--            is before today in America/Denver; draft and cancelled invoices
--            are not receivables
--
-- Today is taken in America/Denver, never the session time zone, so the window
-- and the days overdue match Christopher's calendar.

begin;

-- 1. cash, burn and runway. Always one row for a books member. The two
-- aggregates are lateral so the account and the burn are each read once.
-- The whole row is gated on books.can_read(): a non-member gets no row, not a
-- row of nulls and zeros.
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
from (select 1) as one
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
) as burn on true
where books.can_read();

revoke all on wpa.v_cash_runway from public;
revoke all on wpa.v_cash_runway from anon;
grant select on wpa.v_cash_runway to authenticated;

-- 2. cash-basis revenue per client. The revenue is the credit splits on
-- revenue accounts. A client is attached to the revenue through the invoice
-- that the payment transaction settled (invoices.payment_transaction_id), so
-- money with no invoice has no client and stays out of this card. The same
-- revenue still counts in v_hourly_rate, which is about the whole business.
create or replace view wpa.v_revenue_by_client
with (security_invoker = true) as
select
  c.name as client_name,
  sum(s.amount)::numeric as revenue
from books.transactions t
join books.transaction_splits s on s.transaction_id = t.id
join books.accounts a on a.id = s.account_id
join books.invoices i on i.payment_transaction_id = t.id
join books.clients c on c.id = i.client_id
where a.account_type = 'revenue'
  and not s.is_debit
group by c.id, c.name
having sum(s.amount) > 0
order by sum(s.amount) desc, c.name asc;

revoke all on wpa.v_revenue_by_client from public;
revoke all on wpa.v_revenue_by_client from anon;
grant select on wpa.v_revenue_by_client to authenticated;

-- 3. revenue per logged hour. One row for a books member, gated the same way
-- as v_cash_runway. Revenue is all-time cash-basis revenue; hours are all-time
-- closed work_hours. Either at zero makes the rate null, never a division by
-- zero. An empty work_hours table is a real 0 hours.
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
from (select 1) as one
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
) as work on true
where books.can_read();

revoke all on wpa.v_hourly_rate from public;
revoke all on wpa.v_hourly_rate from anon;
grant select on wpa.v_hourly_rate to authenticated;

-- 4. overdue invoices, oldest due date first. The live status check allows
-- draft, sent, paid, overdue and cancelled. Only sent and overdue invoices are
-- receivables, and only when the due date is before today in America/Denver.
-- The books app never stores 'overdue'; it is here so a stored value from any
-- other writer still reads as overdue.
create or replace view wpa.v_overdue_invoices
with (security_invoker = true) as
select
  i.invoice_number,
  c.name as client_name,
  i.total::numeric as total,
  i.due_date,
  (((now() at time zone 'America/Denver')::date) - i.due_date)::int as days_overdue
from books.invoices i
join books.clients c on c.id = i.client_id
where i.status in ('sent', 'overdue')
  and i.due_date is not null
  and i.due_date < (now() at time zone 'America/Denver')::date
order by i.due_date asc, i.invoice_number asc;

revoke all on wpa.v_overdue_invoices from public;
revoke all on wpa.v_overdue_invoices from anon;
grant select on wpa.v_overdue_invoices to authenticated;

commit;
