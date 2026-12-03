-- Dashboard D3a checks: weekly outreach function and appointments function.
-- Closed list. One named check each.
--
-- This file must fail before 20261202180000_d3a_outreach_widgets.sql applies
-- (I1 calls wpa.f_weekly_outreach, which does not exist yet), and pass twice
-- after it (every check passes again).
--
-- Fixtures use fixed January 2020 dates, not now-relative ones, so no other
-- harness fixture can drift into these weeks and every run sees the same
-- numbers. Denver is MST (UTC-7) through them, so there is no daylight-saving
-- edge in the checks.
--
--   week 2020-01-06  dash-out-old first call (Tue 01-07)
--                    dash-out-boundary text at 23:30 Sunday 01-12
--   week 2020-01-13  dash-out-old second call (Tue 01-14)  not a first touch
--                    dash-out-boundary2 text at 00:30 Monday 01-13
--                    dash-out-appt-three booked 01-15, scheduled 02-03
--   week 2020-01-20  dash-out-new call and email           one first touch
--                    dash-out-meeting meeting              a touch and an appointment
--                    dash-out-note note                    not a touch
--                    dash-out-stage stage_change           not a touch
--   week 2020-01-27  dash-out-appt appointment on 01-28
--                    dash-out-appt-two, occurred_at null, scheduled_for 01-29
--   week 2020-02-03  dash-out-both meeting 02-04 and appointment 02-05
--                    both names for one thing count (I12)
--
-- User A is a books member. User B is signed in and not a books member: these
-- two functions read wpa only, so B sees the same rows as A.

\set ON_ERROR_STOP on
set client_min_messages to warning;

-- ---------------------------------------------------------------- fixtures
reset role;

insert into wpa.wpa_businesses (id, name, lifecycle_stage) values
  ('dash-out-new',       'Outreach New',       'lead'),
  ('dash-out-old',       'Outreach Old',       'lead'),
  ('dash-out-appt',      'Outreach Appt',      'new_prospect'),
  ('dash-out-appt-two',  'Outreach Appt Two',  'new_prospect'),
  ('dash-out-appt-three','Outreach Appt Three','new_prospect'),
  ('dash-out-meeting',   'Outreach Meeting',   'lead'),
  ('dash-out-note',      'Outreach Note',      'lead'),
  ('dash-out-stage',     'Outreach Stage',     'lead'),
  ('dash-out-boundary',  'Outreach Boundary',  'lead'),
  ('dash-out-boundary2', 'Outreach Boundary 2','lead'),
  ('dash-out-both',      'Outreach Both',      'lead')
on conflict (id) do nothing;

delete from wpa.wpa_activity where business_id like 'dash-out-%';

insert into wpa.wpa_activity (business_id, type, summary, occurred_at) values
  -- week 2020-01-06
  ('dash-out-old',        'call', 'dash-out old first call',    timestamptz '2020-01-07 15:00:00+00'),
  ('dash-out-boundary',   'text', 'dash-out sunday night text', timestamptz '2020-01-13 06:30:00+00'),
  -- week 2020-01-13
  ('dash-out-old',        'call', 'dash-out old second call',   timestamptz '2020-01-14 15:00:00+00'),
  ('dash-out-boundary2',  'text', 'dash-out monday morning text', timestamptz '2020-01-13 07:30:00+00'),
  -- week 2020-01-20
  ('dash-out-new',        'call',  'dash-out new call',  timestamptz '2020-01-21 15:00:00+00'),
  ('dash-out-new',        'email', 'dash-out new email', timestamptz '2020-01-22 15:00:00+00'),
  ('dash-out-meeting',    'meeting', 'dash-out meeting', timestamptz '2020-01-21 15:00:00+00'),
  ('dash-out-note',       'note', 'dash-out note',       timestamptz '2020-01-21 15:00:00+00'),
  ('dash-out-stage',      'stage_change', 'Stage moved to lead', timestamptz '2020-01-21 15:00:00+00'),
  -- week 2020-02-03: one meeting and one appointment, both counted in I12
  ('dash-out-both',       'meeting', 'dash-out both meeting', timestamptz '2020-02-04 15:00:00+00');

-- Appointment fixtures need the type value and scheduled_for, both from
-- 20261202120000. Before that migration the red run must fail in I1 on the
-- missing D3a function, not here on a missing column or a bad type value.
do $$
begin
  if not exists (
    select 1
    from information_schema.columns c
    where c.table_schema = 'wpa'
      and c.table_name = 'wpa_activity'
      and c.column_name = 'scheduled_for'
  ) then
    return;
  end if;

  insert into wpa.wpa_activity
    (business_id, type, summary, occurred_at, scheduled_for)
  values
    -- booked 01-15; the appointment itself is 02-03
    ('dash-out-appt-three', 'appointment', 'dash-out appt three booked',
     timestamptz '2020-01-15 15:00:00+00', timestamptz '2020-02-03 15:00:00+00'),
    -- week 2020-01-27
    ('dash-out-appt', 'appointment', 'dash-out appointment held',
     timestamptz '2020-01-28 17:00:00+00', null);

  -- occurred_at null, so f_appointments dates it by scheduled_for. Its touch
  -- date is coalesce(occurred_at, created_at), and created_at is pinned to
  -- December 2019 so it never lands in a January 2020 week.
  insert into wpa.wpa_activity
    (business_id, type, summary, occurred_at, scheduled_for, created_at)
  values
    ('dash-out-appt-two', 'appointment', 'dash-out appointment booked only',
     null, timestamptz '2020-01-29 16:00:00+00', timestamptz '2019-12-01 15:00:00+00'),
    -- week 2020-02-03: the appointment half of the I12 pair
    ('dash-out-both', 'appointment', 'dash-out both appointment',
     timestamptz '2020-02-05 15:00:00+00', null, timestamptz '2020-02-05 15:00:00+00');
end $$;

-- ------------------------------------------------------------------- I1
-- Week of 2020-01-20: the new company and the meeting company are two first
-- touches, and the call, the email and the meeting are three touches. A note
-- and a stage change never count.

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows record;
  v_cnt int;
begin
  select count(*) into v_cnt
  from wpa.f_weekly_outreach(date '2020-01-20', date '2020-01-26');
  if v_cnt <> 1 then
    raise exception 'I1: one-week window returned % rows, expected 1', v_cnt;
  end if;

  select * into v_rows
  from wpa.f_weekly_outreach(date '2020-01-20', date '2020-01-26');

  if v_rows.week_start is distinct from date '2020-01-20' then
    raise exception 'I1: week_start is %, expected Monday 2020-01-20', v_rows.week_start;
  end if;
  if v_rows.first_touches <> 2 then
    raise exception 'I1: first_touches is %, expected 2 (the new company and the meeting)', v_rows.first_touches;
  end if;
  if v_rows.total_touches <> 3 then
    raise exception 'I1: total_touches is %, expected 3 (call, email and meeting)', v_rows.total_touches;
  end if;
end $$;
\echo ok: I1

-- ------------------------------------------------------------------- I2
-- Week of 2020-01-27: one appointment is a touch and a first touch. A booking
-- with no occurred_at is dated by scheduled_for in f_appointments (checked in
-- I6) but not in f_weekly_outreach, which uses coalesce(occurred_at,
-- created_at).

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows record;
begin
  select * into v_rows
  from wpa.f_weekly_outreach(date '2020-01-27', date '2020-02-02');

  if v_rows.week_start is distinct from date '2020-01-27' then
    raise exception 'I2: week_start is %, expected Monday 2020-01-27', v_rows.week_start;
  end if;
  if v_rows.first_touches <> 1 then
    raise exception 'I2: first_touches is %, expected 1 appointment', v_rows.first_touches;
  end if;
  if v_rows.total_touches <> 1 then
    raise exception 'I2: total_touches is %, expected 1 appointment', v_rows.total_touches;
  end if;
end $$;
\echo ok: I2

-- ------------------------------------------------------------------- I3
-- Week of 2020-01-13: the company first touched 2020-01-07 adds a touch but no
-- first touch, while the two companies touched for the first time that week
-- do. A text at 23:30 Sunday belongs to the week before.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows record;
  v_prior record;
begin
  select * into v_rows
  from wpa.f_weekly_outreach(date '2020-01-13', date '2020-01-19');

  if v_rows.week_start is distinct from date '2020-01-13' then
    raise exception 'I3: week_start is %, expected Monday 2020-01-13', v_rows.week_start;
  end if;
  -- boundary2 at Monday 00:30, the old second call, and the 01-15 booking
  if v_rows.total_touches <> 3 then
    raise exception 'I3: total_touches is %, expected 3', v_rows.total_touches;
  end if;
  -- the old company was first touched 01-07, so only boundary2 and the
  -- booking are firsts
  if v_rows.first_touches <> 2 then
    raise exception 'I3: first_touches is %, expected 2 (the old company is not one)', v_rows.first_touches;
  end if;

  -- The 23:30 Sunday text is the prior week's second touch: the old first call
  -- and that text, and nothing from the following week.
  select * into v_prior
  from wpa.f_weekly_outreach(date '2020-01-06', date '2020-01-12');

  if v_prior.week_start is distinct from date '2020-01-06' then
    raise exception 'I3: prior week_start is %, expected Monday 2020-01-06', v_prior.week_start;
  end if;
  if v_prior.total_touches <> 2 then
    raise exception 'I3: the week of 01-06 read % touches, expected the call and the Sunday text',
      v_prior.total_touches;
  end if;
  if v_prior.first_touches <> 2 then
    raise exception 'I3: the week of 01-06 read % first touches, expected 2', v_prior.first_touches;
  end if;
end $$;
\echo ok: I3

-- ------------------------------------------------------------------- I4
-- Weeks in the range are all returned, Monday-start, oldest first, zeros kept.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_weeks date[];
  v_firsts int[];
  v_totals int[];
begin
  select array_agg(w.week_start order by w.week_start),
         array_agg(w.first_touches order by w.week_start),
         array_agg(w.total_touches order by w.week_start)
    into v_weeks, v_firsts, v_totals
  from wpa.f_weekly_outreach(date '2020-01-06', date '2020-02-02') w;

  if v_weeks is distinct from array[
    date '2020-01-06', date '2020-01-13', date '2020-01-20', date '2020-01-27'
  ] then
    raise exception 'I4: weeks read as %, expected four Mondays', v_weeks;
  end if;
  if v_firsts is distinct from array[2, 2, 2, 1] then
    raise exception 'I4: first_touches read as %, expected {2,2,2,1}', v_firsts;
  end if;
  if v_totals is distinct from array[2, 3, 3, 1] then
    raise exception 'I4: total_touches read as %, expected {2,3,3,1}', v_totals;
  end if;

  -- An empty range still returns one row per week, all zeros.
  select array_agg(w.total_touches order by w.week_start) into v_totals
  from wpa.f_weekly_outreach(date '2020-02-10', date '2020-02-23') w;
  if v_totals is distinct from array[0, 0] then
    raise exception 'I4: empty weeks read as %, expected {0,0}', v_totals;
  end if;
end $$;
\echo ok: I4

-- ------------------------------------------------------------------- I5
-- A non-Monday window clamps by Denver date and still groups on Monday.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_weeks date[];
  v_firsts int[];
  v_totals int[];
begin
  select array_agg(w.week_start order by w.week_start),
         array_agg(w.first_touches order by w.week_start),
         array_agg(w.total_touches order by w.week_start)
    into v_weeks, v_firsts, v_totals
  from wpa.f_weekly_outreach(date '2020-01-22', date '2020-01-28') w;

  if v_weeks is distinct from array[date '2020-01-20', date '2020-01-27'] then
    raise exception 'I5: weeks read as %, expected the two Mondays', v_weeks;
  end if;
  -- 01-20 week: only the 01-22 email; the call on 01-21 is before from_date,
  -- and so that company's first touch is outside the window.
  if v_totals[1] <> 1 or v_firsts[1] <> 0 then
    raise exception 'I5: first partial week read firsts %, totals %, expected 0 and 1',
      v_firsts[1], v_totals[1];
  end if;
  -- 01-27 week: only the 01-28 appointment; the scheduled 01-29 one is after
  -- to_date.
  if v_totals[2] <> 1 or v_firsts[2] <> 1 then
    raise exception 'I5: second partial week read firsts %, totals %, expected 1 and 1',
      v_firsts[2], v_totals[2];
  end if;
end $$;
\echo ok: I5

-- ------------------------------------------------------------------- I6
-- Appointments per week: coalesce(occurred_at, scheduled_for, created_at), so
-- a scheduled-only booking lands on its scheduled week and an earlier
-- occurred_at wins over a later scheduled_for.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_weeks date[];
  v_counts int[];
begin
  select array_agg(a.week_start order by a.week_start),
         array_agg(a.appointments order by a.week_start)
    into v_weeks, v_counts
  from wpa.f_appointments(date '2020-01-06', date '2020-02-02') a;

  if v_weeks is distinct from array[
    date '2020-01-06', date '2020-01-13', date '2020-01-20', date '2020-01-27'
  ] then
    raise exception 'I6: weeks read as %, expected four Mondays', v_weeks;
  end if;
  -- 01-15 booking, 01-21 meeting, then 01-28 held and 01-29 scheduled-only.
  -- Both names for a meeting count.
  if v_counts is distinct from array[0, 1, 1, 2] then
    raise exception 'I6: appointments read as %, expected {0,1,1,2}', v_counts;
  end if;

  -- Clamped window: the 01-28 booking is inside, the scheduled-only 01-29
  -- booking is outside.
  select array_agg(a.appointments order by a.week_start) into v_counts
  from wpa.f_appointments(date '2020-01-27', date '2020-01-28') a;
  if v_counts is distinct from array[1] then
    raise exception 'I6: one-day window read %, expected {1}', v_counts;
  end if;
end $$;
\echo ok: I6

-- ------------------------------------------------------------------- I7
-- A signed-in user who is not a books member sees the same figures.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_totals int[];
  v_appts int[];
begin
  select array_agg(w.total_touches order by w.week_start) into v_totals
  from wpa.f_weekly_outreach(date '2020-01-06', date '2020-02-02') w;
  if v_totals is distinct from array[2, 3, 3, 1] then
    raise exception 'I7: user B read total_touches %, expected {2,3,3,1}', v_totals;
  end if;

  select array_agg(a.appointments order by a.week_start) into v_appts
  from wpa.f_appointments(date '2020-01-06', date '2020-02-02') a;
  if v_appts is distinct from array[0, 1, 1, 2] then
    raise exception 'I7: user B read appointments %, expected {0,1,1,2}', v_appts;
  end if;
end $$;
\echo ok: I7

-- ------------------------------------------------------------------- I8
-- anon is refused on both functions.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
begin
  begin
    perform count(*) from wpa.f_weekly_outreach(date '2020-01-06', date '2020-02-02');
    raise exception 'I8: anon executed wpa.f_weekly_outreach';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform count(*) from wpa.f_appointments(date '2020-01-06', date '2020-02-02');
    raise exception 'I8: anon executed wpa.f_appointments';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: I8

-- ------------------------------------------------------------------- I9
-- Grants and object shape survive a second apply: authenticated executes,
-- anon does not, both functions are security invoker, exactly two exist.

reset role;

do $$
declare
  v_total int;
  v_definers int;
begin
  if not has_function_privilege('authenticated', 'wpa.f_weekly_outreach(date, date)', 'execute') then
    raise exception 'I9: authenticated cannot execute f_weekly_outreach';
  end if;
  if has_function_privilege('anon', 'wpa.f_weekly_outreach(date, date)', 'execute') then
    raise exception 'I9: anon can execute f_weekly_outreach';
  end if;
  if not has_function_privilege('authenticated', 'wpa.f_appointments(date, date)', 'execute') then
    raise exception 'I9: authenticated cannot execute f_appointments';
  end if;
  if has_function_privilege('anon', 'wpa.f_appointments(date, date)', 'execute') then
    raise exception 'I9: anon can execute f_appointments';
  end if;

  select count(*), count(*) filter (where p.prosecdef)
    into v_total, v_definers
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'wpa' and p.proname in ('f_weekly_outreach', 'f_appointments');
  if v_total <> 2 then
    raise exception 'I9: expected 2 outreach functions, found %', v_total;
  end if;
  if v_definers <> 0 then
    raise exception 'I9: % outreach function(s) are security definer', v_definers;
  end if;
end $$;
\echo ok: I9

-- ------------------------------------------------------------------- I11
-- Calls per week: only type = 'call' counts, one figure per Denver Monday
-- week. The four fixture weeks hold one call each except the last.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_calls int[];
  v_one int;
begin
  select array_agg(w.calls order by w.week_start) into v_calls
  from wpa.f_weekly_outreach(date '2020-01-06', date '2020-02-02') w;

  if v_calls is distinct from array[1, 1, 1, 0] then
    raise exception 'I11: calls read as %, expected {1,1,1,0}', v_calls;
  end if;

  select w.calls into v_one
  from wpa.f_weekly_outreach(date '2020-01-20', date '2020-01-26') w;
  if v_one <> 1 then
    raise exception 'I11: the 01-20 week read % calls, expected 1', v_one;
  end if;
end $$;
\echo ok: I11

-- ------------------------------------------------------------------- I12
-- Item 7: one meeting and one appointment in the same week are BOTH touches
-- and BOTH appointments. Two names exist because the activity form writes
-- appointment while older rows carry meeting.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows record;
  v_appts int;
begin
  select * into v_rows
  from wpa.f_weekly_outreach(date '2020-02-03', date '2020-02-09');

  if v_rows.first_touches <> 1 then
    raise exception 'I12: first_touches is %, expected 1 (the meeting is the first touch)', v_rows.first_touches;
  end if;
  if v_rows.total_touches <> 2 then
    raise exception 'I12: total_touches is %, expected 2 (meeting and appointment)', v_rows.total_touches;
  end if;
  if v_rows.calls <> 0 then
    raise exception 'I12: calls is %, expected 0', v_rows.calls;
  end if;

  select a.appointments into v_appts
  from wpa.f_appointments(date '2020-02-03', date '2020-02-09') a;
  if v_appts <> 2 then
    raise exception 'I12: appointments is %, expected 2 (meeting and appointment)', v_appts;
  end if;
end $$;
\echo ok: I12

-- ------------------------------------------------------------------ I10
-- The second half of the activity logger path: an appointment row takes a
-- scheduled_for by direct update, and the value reads back. append_activity
-- itself is not defined in this harness (it is live-only); what this check
-- proves is that the table's existing policy lets a signed-in user set the
-- column on the row the RPC returns, so no policy has to be widened.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_id int;
  v_when timestamptz := timestamptz '2020-01-30 17:00:00+00';
  v_type text;
  v_back timestamptz;
  v_aff int;
begin
  insert into wpa.wpa_activity (business_id, type, summary, occurred_at)
  values ('dash-out-new', 'appointment', 'dash-out i10 appointment',
          timestamptz '2020-01-29 15:00:00+00')
  returning id into v_id;

  update wpa.wpa_activity set scheduled_for = v_when where id = v_id;
  get diagnostics v_aff = row_count;
  if v_aff <> 1 then
    raise exception 'I10: the scheduled_for update touched % rows, expected 1', v_aff;
  end if;

  select a.type, a.scheduled_for into v_type, v_back
  from wpa.wpa_activity a where a.id = v_id;

  if v_type is distinct from 'appointment' then
    raise exception 'I10: type read back as %, expected appointment', v_type;
  end if;
  if v_back is distinct from v_when then
    raise exception 'I10: scheduled_for read back as %, expected %', v_back, v_when;
  end if;
end $$;
\echo ok: I10
