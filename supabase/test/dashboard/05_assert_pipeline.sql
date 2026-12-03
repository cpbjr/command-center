-- Dashboard D3b checks: lead sources, sales cycle and pipeline value.
-- Closed list. One named check each.
--
-- This file must fail before 20261202200000_d3b_pipeline_widgets.sql applies
-- (J1 reads wpa.v_lead_sources, which does not exist yet), and pass twice
-- after it (every check passes again).
--
-- The whole file runs in one transaction and rolls back at the end, so the
-- fixtures never leak into another run. It also empties the three CRM tables
-- inside that transaction, because this file runs last and the views aggregate
-- every company: the earlier cards' fixtures must not drift the expected
-- numbers. The rollback puts them back.
--
-- Fixtures use fixed February and March 2020 dates. Denver is MST (UTC-7)
-- through them, so there is no daylight-saving edge in the checks.
--
--   dash-pipe-web-1     referral, lead:          call 02-03, appointment 02-13
--                                               (scheduled_for, 10 days)
--   dash-pipe-web-2     referral, client:        call 02-01, client 02-11
--                                               (history, 10 days)
--   dash-pipe-ended     referral, relationship_ended: company only
--   dash-pipe-google-1  maps_scan, new_prospect: email 02-03, appointment 02-23
--                                               (20 days)
--   dash-pipe-google-2  maps_scan, client:       email 02-01, client 02-15
--                                               (history, 14 days)
--   dash-pipe-none      null source, identified: estimated value 250
--   dash-pipe-empty     null source, lead
--                       (the D8 check forbids an empty string, so both empty
--                       cases are seeded as null)
--   dash-pipe-flyer     event, identified:       call 02-10, no appointment
--   dash-pipe-tz        event, lead:             text at 23:30 Denver on 02-03,
--                                               appointment 00:30 Denver on 02-05
--                                               (2 Denver days, 1 UTC day)
--   dash-pipe-appt-only inbound, identified:     appointment 03-01, so the
--                                               appointment is its first touch
--                                               (0 days)
--
-- Appointment gaps: (10 + 20 + 2 + 0) / 4 = 8.
-- Client gaps:      (10 + 14) / 2 = 12.

\set ON_ERROR_STOP on
set client_min_messages to warning;

begin;

-- ---------------------------------------------------------- phase A fixtures
-- Businesses only, no activity and no history, so the sales cycle measures are
-- null before phase B. Missing views mean the red run: leave the data alone and
-- let J1 fail on the missing view.
reset role;

do $$
begin
  if to_regclass('wpa.v_lead_sources') is null
     or to_regclass('wpa.v_sales_cycle') is null
     or to_regclass('wpa.v_pipeline_value') is null then
    return;
  end if;

  delete from wpa.wpa_activity;
  delete from wpa.wpa_stage_history;
  delete from wpa.wpa_businesses;

  insert into wpa.wpa_businesses
    (id, name, lifecycle_stage, lead_source, est_monthly_value)
  values
    ('dash-pipe-web-1',    'Pipeline Web One',      'lead',               'referral', 1000),
    ('dash-pipe-web-2',    'Pipeline Web Two',      'client',             'referral', null),
    ('dash-pipe-ended',    'Pipeline Ended',        'relationship_ended', 'referral', null),
    ('dash-pipe-google-1', 'Pipeline Google One',   'new_prospect',       'maps_scan', null),
    ('dash-pipe-google-2', 'Pipeline Google Two',   'client',             'maps_scan', null),
    ('dash-pipe-none',     'Pipeline No Source',    'identified',         null,       250),
    ('dash-pipe-empty',    'Pipeline Empty Source', 'lead',               null,       null),
    ('dash-pipe-flyer',    'Pipeline Flyer',        'identified',         'event',    2000),
    ('dash-pipe-tz',       'Pipeline Timezone',     'lead',               'event',    null),
    ('dash-pipe-appt-only','Pipeline Appt Only',    'identified',         'inbound',  null);
end $$;

-- ------------------------------------------------------------------- J1
-- One row per distinct, non-empty lead source, with the client count. A
-- relationship_ended company counts in companies but not clients, and a null
-- or empty source gets no row. Sources are the six D8 canonical values, so the
-- expected labels are lowercase: event (2), inbound (1), maps_scan (2),
-- referral (3).

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_sources text[];
  v_companies int[];
  v_clients int[];
  v_empty int;
begin
  select array_agg(s.source order by s.source),
         array_agg(s.companies order by s.source),
         array_agg(s.clients order by s.source)
    into v_sources, v_companies, v_clients
  from wpa.v_lead_sources s;

  if v_sources is distinct from array['event', 'inbound', 'maps_scan', 'referral'] then
    raise exception 'J1: sources read as %, expected {event,inbound,maps_scan,referral}', v_sources;
  end if;
  if v_companies is distinct from array[2, 1, 2, 3] then
    raise exception 'J1: companies read as %, expected {2,1,2,3}', v_companies;
  end if;
  if v_clients is distinct from array[0, 0, 1, 1] then
    raise exception 'J1: clients read as %, expected {0,0,1,1}', v_clients;
  end if;

  select count(*) into v_empty
  from wpa.v_lead_sources s
  where s.source is null or btrim(s.source) = '';
  if v_empty <> 0 then
    raise exception 'J1: % row(s) have an empty source', v_empty;
  end if;
end $$;
\echo ok: J1

-- ------------------------------------------------------------------- J2
-- Three open stages, always present. The identified stage sums 250 + 2000 and
-- ignores the null row in the lead stage. The new_prospect stage has one company
-- whose estimate is null, so its sum is null, not 0.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_ident record;
  v_prospect record;
  v_lead record;
begin
  select count(*) into v_rows from wpa.v_pipeline_value;
  if v_rows <> 3 then
    raise exception 'J2: % pipeline rows, expected 3 open stages', v_rows;
  end if;

  select * into v_ident from wpa.v_pipeline_value where stage = 'identified';
  if v_ident.companies <> 3 then
    raise exception 'J2: identified companies are %, expected 3', v_ident.companies;
  end if;
  if v_ident.est_monthly_value is distinct from 2250 then
    raise exception 'J2: identified value is %, expected 2250', v_ident.est_monthly_value;
  end if;

  select * into v_prospect from wpa.v_pipeline_value where stage = 'new_prospect';
  if v_prospect.companies <> 1 then
    raise exception 'J2: new_prospect companies are %, expected 1', v_prospect.companies;
  end if;
  if v_prospect.est_monthly_value is not null then
    raise exception 'J2: new_prospect value is %, expected null when every value is null',
      v_prospect.est_monthly_value;
  end if;

  select * into v_lead from wpa.v_pipeline_value where stage = 'lead';
  if v_lead.companies <> 3 then
    raise exception 'J2: lead companies are %, expected 3', v_lead.companies;
  end if;
  if v_lead.est_monthly_value is distinct from 1000 then
    raise exception 'J2: lead value is %, expected 1000', v_lead.est_monthly_value;
  end if;
end $$;
\echo ok: J2

-- ------------------------------------------------------------------- J3
-- Before any touch or history row lands, all four sales cycle measures are
-- null or zero: null, not 0, for an average with no data.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_cycle record;
begin
  select count(*) into v_rows from wpa.v_sales_cycle;
  if v_rows <> 1 then
    raise exception 'J3: % sales cycle rows, expected 1', v_rows;
  end if;

  select * into v_cycle from wpa.v_sales_cycle;
  if v_cycle.avg_days_to_appointment is not null then
    raise exception 'J3: avg_days_to_appointment is %, expected null', v_cycle.avg_days_to_appointment;
  end if;
  if v_cycle.avg_days_to_client is not null then
    raise exception 'J3: avg_days_to_client is %, expected null', v_cycle.avg_days_to_client;
  end if;
  if v_cycle.companies_with_appointment <> 0 then
    raise exception 'J3: companies_with_appointment is %, expected 0', v_cycle.companies_with_appointment;
  end if;
  if v_cycle.companies_to_client <> 0 then
    raise exception 'J3: companies_to_client is %, expected 0', v_cycle.companies_to_client;
  end if;
end $$;
\echo ok: J3

-- ---------------------------------------------------------- phase B fixtures
-- Activity and history rows. Only runs when the views exist.

reset role;

do $$
begin
  if to_regclass('wpa.v_sales_cycle') is null then
    return;
  end if;

  insert into wpa.wpa_activity
    (business_id, type, summary, occurred_at, scheduled_for, created_at)
  values
    -- web-1: first touch 02-03, appointment booked for 02-13 with no occurred_at
    ('dash-pipe-web-1', 'call', 'pipe web first call',
     timestamptz '2020-02-03 15:00:00+00', null, timestamptz '2020-02-03 15:00:00+00'),
    ('dash-pipe-web-1', 'appointment', 'pipe web appointment',
     null, timestamptz '2020-02-13 15:00:00+00', timestamptz '2019-12-01 15:00:00+00'),
    -- google-1: first touch 02-03, appointment 02-23
    ('dash-pipe-google-1', 'email', 'pipe google first email',
     timestamptz '2020-02-03 15:00:00+00', null, timestamptz '2020-02-03 15:00:00+00'),
    ('dash-pipe-google-1', 'appointment', 'pipe google appointment',
     timestamptz '2020-02-23 15:00:00+00', null, timestamptz '2020-02-23 15:00:00+00'),
    -- tz: 23:30 Denver Sunday, then 00:30 Denver Tuesday. Two Denver days.
    ('dash-pipe-tz', 'text', 'pipe tz sunday night text',
     timestamptz '2020-02-04 06:30:00+00', null, timestamptz '2020-02-04 06:30:00+00'),
    ('dash-pipe-tz', 'appointment', 'pipe tz monday morning appointment',
     null, timestamptz '2020-02-05 07:30:00+00', timestamptz '2019-12-01 15:00:00+00'),
    -- flyer: a touch but no appointment, so it stays out of the appointment mean
    ('dash-pipe-flyer', 'call', 'pipe flyer call',
     timestamptz '2020-02-10 15:00:00+00', null, timestamptz '2020-02-10 15:00:00+00'),
    -- clients: first touches on 02-01, arrival rows below at 02-11 and 02-15
    ('dash-pipe-web-2', 'call', 'pipe web two first call',
     timestamptz '2020-02-01 15:00:00+00', null, timestamptz '2020-02-01 15:00:00+00'),
    ('dash-pipe-google-2', 'email', 'pipe google two first email',
     timestamptz '2020-02-01 15:00:00+00', null, timestamptz '2020-02-01 15:00:00+00'),
    -- appt-only: the appointment is also the first touch, so the gap is 0
    ('dash-pipe-appt-only', 'appointment', 'pipe appt only appointment',
     timestamptz '2020-03-01 15:00:00+00', null, timestamptz '2020-03-01 15:00:00+00');

  insert into wpa.wpa_stage_history
    (business_id, from_stage, to_stage, changed_at, actor)
  values
    ('dash-pipe-web-2',    'lead', 'client', timestamptz '2020-02-11 15:00:00+00', 'seed'),
    ('dash-pipe-google-2', 'lead', 'client', timestamptz '2020-02-15 15:00:00+00', 'seed');
end $$;

-- ------------------------------------------------------------------- J4
-- Appointment gaps: scheduled_for dates a booking with no occurred_at, and the
-- gaps are Denver calendar days. (10 + 20 + 2 + 0) / 4 = 8.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cycle record;
begin
  select * into v_cycle from wpa.v_sales_cycle;

  if v_cycle.avg_days_to_appointment is distinct from 8 then
    raise exception 'J4: avg_days_to_appointment is %, expected 8', v_cycle.avg_days_to_appointment;
  end if;
  if v_cycle.companies_with_appointment <> 4 then
    raise exception 'J4: companies_with_appointment is %, expected 4', v_cycle.companies_with_appointment;
  end if;
end $$;
\echo ok: J4

-- ------------------------------------------------------------------- J5
-- Client gaps come from the to_stage=client history rows. (10 + 14) / 2 = 12.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cycle record;
begin
  select * into v_cycle from wpa.v_sales_cycle;

  if v_cycle.avg_days_to_client is distinct from 12 then
    raise exception 'J5: avg_days_to_client is %, expected 12', v_cycle.avg_days_to_client;
  end if;
  if v_cycle.companies_to_client <> 2 then
    raise exception 'J5: companies_to_client is %, expected 2', v_cycle.companies_to_client;
  end if;
end $$;
\echo ok: J5

-- ------------------------------------------------------------------- J6
-- A signed-in user who is not a books member sees the same figures: these
-- views read wpa only.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_sources int;
  v_cycle record;
  v_value numeric;
begin
  select count(*) into v_sources from wpa.v_lead_sources;
  if v_sources <> 4 then
    raise exception 'J6: user B read % lead source rows, expected 4', v_sources;
  end if;

  select * into v_cycle from wpa.v_sales_cycle;
  if v_cycle.avg_days_to_appointment is distinct from 8
     or v_cycle.avg_days_to_client is distinct from 12 then
    raise exception 'J6: user B read averages %, %, expected 8 and 12',
      v_cycle.avg_days_to_appointment, v_cycle.avg_days_to_client;
  end if;

  select sum(est_monthly_value) into v_value from wpa.v_pipeline_value;
  if v_value is distinct from 3250 then
    raise exception 'J6: user B read pipeline value %, expected 3250', v_value;
  end if;
end $$;
\echo ok: J6

-- ------------------------------------------------------------------- J7
-- anon is refused on all three views.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
begin
  begin
    perform count(*) from wpa.v_lead_sources;
    raise exception 'J7: anon read wpa.v_lead_sources';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.v_sales_cycle;
    raise exception 'J7: anon read wpa.v_sales_cycle';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.v_pipeline_value;
    raise exception 'J7: anon read wpa.v_pipeline_value';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: J7

-- ------------------------------------------------------------------- J8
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
    and c.relname in ('v_lead_sources', 'v_sales_cycle', 'v_pipeline_value');

  if v_total <> 3 then
    raise exception 'J8: expected 3 pipeline views, found %', v_total;
  end if;
  if v_not_invoker <> 0 then
    raise exception 'J8: % pipeline view(s) are not security invoker', v_not_invoker;
  end if;

  if not has_table_privilege('authenticated', 'wpa.v_lead_sources', 'select') then
    raise exception 'J8: authenticated cannot select v_lead_sources';
  end if;
  if not has_table_privilege('authenticated', 'wpa.v_sales_cycle', 'select') then
    raise exception 'J8: authenticated cannot select v_sales_cycle';
  end if;
  if not has_table_privilege('authenticated', 'wpa.v_pipeline_value', 'select') then
    raise exception 'J8: authenticated cannot select v_pipeline_value';
  end if;
  if has_table_privilege('anon', 'wpa.v_lead_sources', 'select')
     or has_table_privilege('anon', 'wpa.v_sales_cycle', 'select')
     or has_table_privilege('anon', 'wpa.v_pipeline_value', 'select') then
    raise exception 'J8: anon can select a pipeline view';
  end if;
end $$;
\echo ok: J8

-- ------------------------------------------------------------------- J9
-- A signed-in user can set and clear the estimate on the base table, and the
-- pipeline view reads the new totals on the next select. This is the database
-- half of the lead form's save path: the same table update, no RPC.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_identified numeric;
  v_lead numeric;
begin
  update wpa.wpa_businesses
  set est_monthly_value = 750
  where id = 'dash-pipe-none';

  select est_monthly_value into v_identified
  from wpa.v_pipeline_value
  where stage = 'identified';

  if v_identified is distinct from 2750 then
    raise exception 'J9: identified value after the save is %, expected 2750', v_identified;
  end if;

  update wpa.wpa_businesses
  set est_monthly_value = null
  where id = 'dash-pipe-web-1';

  select est_monthly_value into v_lead
  from wpa.v_pipeline_value
  where stage = 'lead';

  if v_lead is not null then
    raise exception 'J9: lead value after clearing its only estimate is %, expected null', v_lead;
  end if;
end $$;
\echo ok: J9

rollback;
