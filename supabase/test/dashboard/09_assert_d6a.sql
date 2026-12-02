-- Dashboard D6a checks: the MCP read path for the two single-row money views.
--
-- This file must fail before 20261202500000_d6a_mcp_views.sql applies (the
-- views and the can_read function do not exist yet), and it must pass twice
-- after the dashboard and money migrations.
--
-- On the D4b definitions, which still carry `where books.can_read()`, the
-- service-role check below is red: auth.uid() is null there, so can_read() is
-- false and the view returns no row even though the service role can read the
-- underlying books tables. After D6a the driving row comes from books.members,
-- so row security still hides it from a non-member while the service role,
-- which bypasses row security, reads one row.
--
-- The whole file runs in one transaction and rolls back, so the fixtures never
-- leak. Expected figures: cash 5000, burn 120 in the trailing window, runway
-- 5000 / 120 = 41.67 months, revenue 1000 over 2.0 closed hours = 500 an hour.

\set ON_ERROR_STOP on
set client_min_messages to warning;

begin;

-- ------------------------------------------------------------ fixtures
reset role;

delete from books.invoices;
delete from books.work_hours;
delete from books.clients;
delete from books.transaction_splits;
delete from books.transactions;
delete from books.accounts;
delete from books.members;

insert into books.members (user_id, role)
values ('11111111-1111-1111-1111-111111111111', 'owner');

insert into books.accounts (id, name, account_type, balance) values
  ('a0000000-0000-0000-0000-000000000001', 'Business Checking', 'asset', 5000),
  ('a0000000-0000-0000-0000-000000000002', 'Business Revenue', 'revenue', 0),
  ('a0000000-0000-0000-0000-000000000003', 'Software', 'expense', 0);

insert into books.transactions (id, "date", description, transaction_type) values
  ('70000000-0000-0000-0000-000000000001',
   (now() at time zone 'America/Denver')::date - 10, 'Software', 'owner_paid_expense'),
  ('70000000-0000-0000-0000-000000000002',
   (now() at time zone 'America/Denver')::date - 20, 'Client payment', 'income');

insert into books.transaction_splits (transaction_id, account_id, amount, is_debit) values
  ('70000000-0000-0000-0000-000000000001',
   'a0000000-0000-0000-0000-000000000003', 120, true),
  ('70000000-0000-0000-0000-000000000002',
   'a0000000-0000-0000-0000-000000000002', 1000, false);

insert into books.work_hours (id, work_date, start_time, end_time, hourly_rate) values
  ('e0000000-0000-0000-0000-000000000001',
   (now() at time zone 'America/Denver')::date - 1,
   ((now() at time zone 'America/Denver')::date - 1)::timestamp + time '09:00',
   ((now() at time zone 'America/Denver')::date - 1)::timestamp + time '11:00',
   100);

-- ------------------------------------------------------- service role stub
-- The live project grants the service role on wpa, not on the books schema,
-- because books is a separate app. Grant it here only so this transaction can
-- stand in for the MCP's service-role connection. The rollback removes it.
grant usage on schema wpa, books to service_role;
grant select on wpa.v_cash_runway, wpa.v_hourly_rate to service_role;
grant select on books.accounts, books.transactions, books.transaction_splits,
  books.work_hours, books.members to service_role;
grant execute on function books.can_read() to service_role;

-- ------------------------------------------------------------------- L1
-- The service role (no auth uid) reads one row from both views, with the real
-- figures. This is the check that is red on the D4b definitions.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role service_role;

do $$
declare
  v_rows int;
  v_cash numeric;
  v_burn numeric;
  v_runway numeric;
  v_revenue numeric;
  v_hours numeric;
  v_rate numeric;
begin
  select count(*) into v_rows from wpa.v_cash_runway;
  if v_rows <> 1 then
    raise exception 'D6a L1: service role read % cash rows, expected 1', v_rows;
  end if;

  select cash, burn_3mo, runway_months
    into v_cash, v_burn, v_runway
  from wpa.v_cash_runway;

  if v_cash is distinct from 5000 then
    raise exception 'D6a L1: service role cash read as %, expected 5000', v_cash;
  end if;
  if v_burn is distinct from 120 then
    raise exception 'D6a L1: service role burn read as %, expected 120', v_burn;
  end if;
  if round(v_runway, 2) is distinct from 41.67 then
    raise exception 'D6a L1: service role runway read as %, expected 41.67', v_runway;
  end if;

  select count(*) into v_rows from wpa.v_hourly_rate;
  if v_rows <> 1 then
    raise exception 'D6a L1: service role read % hourly rows, expected 1', v_rows;
  end if;

  select revenue, hours, hourly_rate
    into v_revenue, v_hours, v_rate
  from wpa.v_hourly_rate;

  if v_revenue is distinct from 1000 then
    raise exception 'D6a L1: service role revenue read as %, expected 1000', v_revenue;
  end if;
  if v_hours is distinct from 2 then
    raise exception 'D6a L1: service role hours read as %, expected 2', v_hours;
  end if;
  if v_rate is distinct from 500 then
    raise exception 'D6a L1: service role hourly rate read as %, expected 500', v_rate;
  end if;
end $$;
\echo ok: D6a L1

-- ------------------------------------------------------------------- L2
-- A signed-in user who is not a books member still reads nothing. Row security
-- on books.members now carries the gate.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_cash int;
  v_hourly int;
begin
  select count(*) into v_cash from wpa.v_cash_runway;
  if v_cash <> 0 then
    raise exception 'D6a L2: non-member read % cash rows, expected 0', v_cash;
  end if;

  select count(*) into v_hourly from wpa.v_hourly_rate;
  if v_hourly <> 0 then
    raise exception 'D6a L2: non-member read % hourly rows, expected 0', v_hourly;
  end if;
end $$;
\echo ok: D6a L2

-- ------------------------------------------------------------------- L3
-- A books member still reads one row from both views, with the same figures.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_cash numeric;
  v_runway numeric;
  v_rate numeric;
begin
  select count(*) into v_rows from wpa.v_cash_runway;
  if v_rows <> 1 then
    raise exception 'D6a L3: member read % cash rows, expected 1', v_rows;
  end if;

  select cash, runway_months into v_cash, v_runway from wpa.v_cash_runway;
  if v_cash is distinct from 5000 then
    raise exception 'D6a L3: member cash read as %, expected 5000', v_cash;
  end if;
  if round(v_runway, 2) is distinct from 41.67 then
    raise exception 'D6a L3: member runway read as %, expected 41.67', v_runway;
  end if;

  select count(*) into v_rows from wpa.v_hourly_rate;
  if v_rows <> 1 then
    raise exception 'D6a L3: member read % hourly rows, expected 1', v_rows;
  end if;
  select hourly_rate into v_rate from wpa.v_hourly_rate;
  if v_rate is distinct from 500 then
    raise exception 'D6a L3: member hourly rate read as %, expected 500', v_rate;
  end if;
end $$;
\echo ok: D6a L3

-- ------------------------------------------------------------------- L4
-- Shape survives: exactly three output columns each, both security invoker,
-- no can_read() call left in either definition, authenticated can select and
-- anon cannot.

reset role;

do $$
declare
  v_cols text[];
  v_view text;
  v_def text;
begin
  foreach v_view in array array['wpa.v_cash_runway', 'wpa.v_hourly_rate'] loop
    if not coalesce(
      (select c.reloptions @> array['security_invoker=true']
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'wpa' and c.relname = split_part(v_view, '.', 2)),
      false) then
      raise exception 'D6a L4: % is not security invoker', v_view;
    end if;

    if has_table_privilege('anon', v_view, 'select') then
      raise exception 'D6a L4: anon can select %', v_view;
    end if;
    if not has_table_privilege('authenticated', v_view, 'select') then
      raise exception 'D6a L4: authenticated cannot select %', v_view;
    end if;

    v_def := pg_get_viewdef(v_view::regclass);
    if position('can_read' in v_def) > 0 then
      raise exception 'D6a L4: % still calls can_read', v_view;
    end if;
  end loop;

  select array_agg(column_name::text order by ordinal_position)
    into v_cols
  from information_schema.columns
  where table_schema = 'wpa' and table_name = 'v_cash_runway';
  if v_cols is distinct from array['cash', 'burn_3mo', 'runway_months'] then
    raise exception 'D6a L4: v_cash_runway columns read as %', v_cols;
  end if;

  select array_agg(column_name::text order by ordinal_position)
    into v_cols
  from information_schema.columns
  where table_schema = 'wpa' and table_name = 'v_hourly_rate';
  if v_cols is distinct from array['revenue', 'hours', 'hourly_rate'] then
    raise exception 'D6a L4: v_hourly_rate columns read as %', v_cols;
  end if;
end $$;
\echo ok: D6a L4

rollback;
