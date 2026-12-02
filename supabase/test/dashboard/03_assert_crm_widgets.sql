-- Dashboard D2 checks: stage board view, stage movement function, quiet leads
-- function. Closed list. One named check each.
--
-- This file must fail before 20261202160000_d2_crm_widgets.sql applies (H1
-- selects wpa.v_stage_board, which does not exist yet), and pass twice after
-- it (every check passes again).
--
-- User A is a books member. User B is a signed-in user who is not a books
-- member: these three objects read wpa only, so B sees the same rows as A.

\set ON_ERROR_STOP on
set client_min_messages to warning;

-- ---------------------------------------------------------------- fixtures
-- Shape-only fixtures. Businesses are inserted once and never re-staged, so a
-- repeat run writes no trigger history for them.
reset role;

insert into wpa.wpa_businesses (id, name, lifecycle_stage) values
  ('dash-crm-none',    'CRM No Touch',     'lead'),
  ('dash-crm-quiet',   'CRM Quiet Forty',  'lead'),
  ('dash-crm-quiet2',  'CRM Quiet Twenty', 'new_prospect'),
  ('dash-crm-touch',   'CRM Recent Touch', 'lead'),
  ('dash-crm-ident',   'CRM Identified',   'identified'),
  ('dash-crm-client',  'CRM Old Client',   'client'),
  ('dash-crm-dropped', 'CRM Old Dropped',  'dropped')
on conflict (id) do nothing;

-- Rebuild the activity and history rows for these businesses on every run, so
-- each run sees exactly the same timestamps.
delete from wpa.wpa_activity where business_id like 'dash-crm-%';

-- Stage history arrives with 20261202120000. Before that migration the red run
-- must fail in H1 on the missing D2 view, not here on a missing table, so this
-- block does nothing when the table is absent.
do $$
begin
  if to_regclass('wpa.wpa_stage_history') is null then
    return;
  end if;

  delete from wpa.wpa_stage_history where business_id like 'dash-crm-%';
end $$;

-- dash-crm-quiet: last real touch is the email 40 days ago. The meeting is 1
-- day old on purpose: a meeting is not a call, email or text, so it must not
-- count as a touch.
insert into wpa.wpa_activity (business_id, type, summary, occurred_at) values
  ('dash-crm-quiet',   'call',  'dash-crm call 60 days',  now() - interval '60 days'),
  ('dash-crm-quiet',   'email', 'dash-crm email 40 days', now() - interval '40 days'),
  ('dash-crm-quiet',   'meeting', 'dash-crm meeting 1 day', now() - interval '1 day');

-- dash-crm-quiet2: one text 20 days ago.
insert into wpa.wpa_activity (business_id, type, summary, occurred_at) values
  ('dash-crm-quiet2',  'text',  'dash-crm text 20 days', now() - interval '20 days');

-- dash-crm-touch: called 2 days ago, so not quiet at 14 days.
insert into wpa.wpa_activity (business_id, type, summary, occurred_at) values
  ('dash-crm-touch',   'call',  'dash-crm call 2 days',  now() - interval '2 days');

-- dash-crm-client: an old touch, but the stage is client, so it is never here.
insert into wpa.wpa_activity (business_id, type, summary, occurred_at) values
  ('dash-crm-client',  'call',  'dash-crm call 100 days', now() - interval '100 days');

-- Movement rows: two inside a 3-day window, one 20 days back, one in the
-- future (outside a window that ends now). Same missing-table guard as above.
do $$
begin
  if to_regclass('wpa.wpa_stage_history') is null then
    return;
  end if;

  insert into wpa.wpa_stage_history
    (business_id, from_stage, to_stage, changed_at, actor)
  values
    ('dash-crm-ident',  'identified',   'new_prospect', now() - interval '1 day',  'seed'),
    ('dash-crm-quiet',  'new_prospect', 'lead',         now() - interval '2 days', 'seed'),
    ('dash-crm-quiet2', 'identified',   'new_prospect', now() - interval '20 days', 'seed'),
    ('dash-crm-touch',  'lead',         'client',       now() + interval '1 day',  'seed');
end $$;

-- ------------------------------------------------------------------- H1
-- The stage board has one row per stage present, each count matches the base
-- table, and the counts add up to every company.

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_stages int;
  v_total int;
  v_base_total int;
  v_leads int;
  v_base_leads int;
begin
  select count(*) into v_rows from wpa.v_stage_board;
  select count(distinct lifecycle_stage) into v_stages from wpa.wpa_businesses;
  if v_rows <> v_stages then
    raise exception 'H1: stage board has % rows, expected one per stage (%)', v_rows, v_stages;
  end if;

  select coalesce(sum(company_count), 0) into v_total from wpa.v_stage_board;
  select count(*) into v_base_total from wpa.wpa_businesses;
  if v_total <> v_base_total then
    raise exception 'H1: stage board counts add up to %, base table has %', v_total, v_base_total;
  end if;

  select company_count into v_leads from wpa.v_stage_board where stage = 'lead';
  select count(*) into v_base_leads from wpa.wpa_businesses where lifecycle_stage = 'lead';
  if v_leads is distinct from v_base_leads then
    raise exception 'H1: lead count is %, base table has %', v_leads, v_base_leads;
  end if;
end $$;
\echo ok: H1

-- ------------------------------------------------------------------- H2
-- A signed-in user who is not a books member reads the same rows. These
-- objects read wpa only, so nothing here is refused for B.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_a int;
  v_b int;
  v_moves int;
  v_quiet int;
begin
  select coalesce(sum(company_count), 0) into v_b from wpa.v_stage_board;
  select count(*) into v_a from wpa.wpa_businesses;
  if v_b <> v_a then
    raise exception 'H2: user B read % companies from the stage board, base table has %', v_b, v_a;
  end if;

  select count(*) into v_moves from wpa.f_stage_movement(now() - interval '3 days', now());
  if v_moves < 1 then
    raise exception 'H2: user B got % movement rows, expected at least 1', v_moves;
  end if;

  select count(*) into v_quiet from wpa.f_quiet_leads(14);
  if v_quiet < 1 then
    raise exception 'H2: user B got % quiet leads, expected at least 1', v_quiet;
  end if;
end $$;
\echo ok: H2

-- ------------------------------------------------------------------- H3
-- Stage movement honours both window bounds and orders newest first.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_ids text[];
  v_names text[];
  v_cnt int;
begin
  select array_agg(m.business_id), array_agg(m.business_name)
    into v_ids, v_names
  from wpa.f_stage_movement(now() - interval '3 days', now()) m
  where m.business_id like 'dash-crm-%';

  if v_ids is distinct from array['dash-crm-ident', 'dash-crm-quiet'] then
    raise exception 'H3: 3-day window returned %, expected the two in-window rows newest first', v_ids;
  end if;
  if v_names is distinct from array['CRM Identified', 'CRM Quiet Forty'] then
    raise exception 'H3: names read as %, expected the joined company names', v_names;
  end if;

  -- The 20-day row is inside a 30-day window, the future row never is.
  select count(*) into v_cnt
  from wpa.f_stage_movement(now() - interval '30 days', now()) m
  where m.business_id like 'dash-crm-%';
  if v_cnt <> 3 then
    raise exception 'H3: 30-day window returned % rows, expected 3', v_cnt;
  end if;

  select count(*) into v_cnt
  from wpa.f_stage_movement(now() - interval '30 days', now()) m
  where m.business_id = 'dash-crm-touch';
  if v_cnt <> 0 then
    raise exception 'H3: a future change landed inside a window that ends now';
  end if;

  -- The move carries the stage pair it recorded, not a parsed summary.
  select count(*) into v_cnt
  from wpa.f_stage_movement(now() - interval '3 days', now()) m
  where m.business_id = 'dash-crm-quiet'
    and m.from_stage = 'new_prospect'
    and m.to_stage = 'lead';
  if v_cnt <> 1 then
    raise exception 'H3: the dash-crm-quiet move read back with the wrong stages';
  end if;
end $$;
\echo ok: H3

-- ------------------------------------------------------------------- H4
-- Quiet leads at 14 days: open stages only, the newest touch decides, a
-- meeting never counts, and the no-touch company is last with nulls.
-- Expected order: 40 days, 20 days, then the two no-touch rows by name.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_ids text[];
  v_days int[];
  v_touch timestamptz;
  v_expected_touch timestamptz;
begin
  select array_agg(q.business_id), array_agg(q.days_quiet)
    into v_ids, v_days
  from wpa.f_quiet_leads(14) q
  where q.business_id like 'dash-crm-%';

  if v_ids is distinct from array[
    'dash-crm-quiet', 'dash-crm-quiet2', 'dash-crm-ident', 'dash-crm-none'
  ] then
    raise exception 'H4: quiet leads at 14 days returned %, expected only the open quiet rows', v_ids;
  end if;

  if v_days is distinct from array[40, 20, null, null] then
    raise exception 'H4: days_quiet read as %, expected {40,20,NULL,NULL}', v_days;
  end if;

  -- Latest call, email or text, not the meeting one day ago.
  select q.last_touch into v_touch
  from wpa.f_quiet_leads(14) q where q.business_id = 'dash-crm-quiet';
  select max(coalesce(a.occurred_at, a.created_at)) into v_expected_touch
  from wpa.wpa_activity a
  where a.business_id = 'dash-crm-quiet' and a.type in ('call', 'email', 'text');
  if v_touch is distinct from v_expected_touch then
    raise exception 'H4: last_touch is %, expected the newest call/email/text %', v_touch, v_expected_touch;
  end if;

  if exists (
    select 1 from wpa.f_quiet_leads(14) q
    where q.business_id in ('dash-crm-client', 'dash-crm-dropped', 'dash-crm-touch')
  ) then
    raise exception 'H4: a client, a dropped company or a recently touched lead showed up';
  end if;

  if (select stage from wpa.f_quiet_leads(14) where business_id = 'dash-crm-quiet2')
       is distinct from 'new_prospect' then
    raise exception 'H4: stage did not read back as new_prospect';
  end if;
end $$;
\echo ok: H4

-- ------------------------------------------------------------------- H5
-- Quiet leads at 30 days drops the company touched 20 days ago and keeps the
-- 40-day one and the two no-touch ones.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_ids text[];
begin
  select array_agg(q.business_id) into v_ids
  from wpa.f_quiet_leads(30) q
  where q.business_id like 'dash-crm-%';

  if v_ids is distinct from array[
    'dash-crm-quiet', 'dash-crm-ident', 'dash-crm-none'
  ] then
    raise exception 'H5: quiet leads at 30 days returned %, expected the 40-day row and the no-touch rows', v_ids;
  end if;

  if (select count(*) from wpa.f_quiet_leads(7) q
      where q.business_id = 'dash-crm-touch') <> 0 then
    raise exception 'H5: a lead touched 2 days ago is quiet at 7 days';
  end if;
end $$;
\echo ok: H5

-- ------------------------------------------------------------------- H6
-- anon is refused on the view and on both functions.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
begin
  begin
    perform 1 from wpa.v_stage_board limit 1;
    raise exception 'H6: anon read wpa.v_stage_board';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.f_stage_movement(now() - interval '1 day', now());
    raise exception 'H6: anon executed wpa.f_stage_movement';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.f_quiet_leads(14);
    raise exception 'H6: anon executed wpa.f_quiet_leads';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: H6

-- ------------------------------------------------------------------- H7
-- Grants and object shape survive a second apply: authenticated reads, anon
-- does not, both functions are security invoker, the view is security_invoker.

reset role;

do $$
declare
  v_total int;
  v_definers int;
  v_invoker text;
begin
  if not has_table_privilege('authenticated', 'wpa.v_stage_board', 'select') then
    raise exception 'H7: authenticated cannot select the stage board view';
  end if;
  if has_table_privilege('anon', 'wpa.v_stage_board', 'select') then
    raise exception 'H7: anon can select the stage board view';
  end if;

  if not has_function_privilege('authenticated', 'wpa.f_stage_movement(timestamptz, timestamptz)', 'execute') then
    raise exception 'H7: authenticated cannot execute f_stage_movement';
  end if;
  if has_function_privilege('anon', 'wpa.f_stage_movement(timestamptz, timestamptz)', 'execute') then
    raise exception 'H7: anon can execute f_stage_movement';
  end if;
  if not has_function_privilege('authenticated', 'wpa.f_quiet_leads(int)', 'execute') then
    raise exception 'H7: authenticated cannot execute f_quiet_leads';
  end if;
  if has_function_privilege('anon', 'wpa.f_quiet_leads(int)', 'execute') then
    raise exception 'H7: anon can execute f_quiet_leads';
  end if;

  select count(*), count(*) filter (where p.prosecdef)
    into v_total, v_definers
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'wpa' and p.proname in ('f_stage_movement', 'f_quiet_leads');
  if v_total <> 2 then
    raise exception 'H7: expected 2 CRM functions, found %', v_total;
  end if;
  if v_definers <> 0 then
    raise exception 'H7: % movement or quiet-lead function(s) are security definer', v_definers;
  end if;

  select array_to_string(c.reloptions, ',') into v_invoker
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'wpa' and c.relname = 'v_stage_board';
  if v_invoker is distinct from 'security_invoker=true' then
    raise exception 'H7: the stage board view is not security_invoker, options: %', v_invoker;
  end if;
end $$;
\echo ok: H7
