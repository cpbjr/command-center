-- Dashboard D5 checks: today's tasks, the review inbox, and Bob's latest
-- activity. Closed list. One named check each.
--
-- This file must fail before 20261202400000_d5_today_widgets.sql applies
-- (M1 reads wpa.v_today_tasks, which does not exist yet), and pass twice after
-- it.
--
-- The whole file runs in one transaction and rolls back at the end, so the
-- fixtures never leak into another run or drift an earlier card's checks.
--
-- Fixtures use dates relative to today in America/Denver, so "due today",
-- "overdue" and "tomorrow" are the same on any run day.
--
--   companies  Acme Co (dash-t1), Beta LLC (dash-t2)
--   contract   9001 -> Beta LLC
--   tasks      1001 todo          due today-3  business Acme
--              1002 in_progress   due today    contract 9001 (company Beta)
--              1003 blocked         due today    business Acme and contract 9001
--              1011 todo            due today    no company
--              1004 todo            due tomorrow (excluded)
--              1005 done            due today-1  (excluded: done)
--              1006 todo template   due today-5  (excluded: template)
--              1010 todo            no due date  (excluded)
--              1007 review          updated 2 days ago,  business Acme
--              1008 review          updated 1 day ago,   contract 9001 (Beta)
--              1009 review          updated 10 days ago, business Acme
--              1012 review template updated 30 days ago (excluded)
--   activity   13 bob rows: one with occurred_at null and created_at now, then
--              twelve at 1..12 hours ago. One non-bob row newer than all of
--              them, which must stay out.
--
-- Expected: today's tasks 1001, 1002, 1003, 1011 in that order with days
-- overdue 3, 0, 0, 0 and companies Acme Co, Beta LLC, Acme Co, null. Review
-- inbox 1009, 1007, 1008 in that order. Bob activity the fallback row first,
-- then 1..9 hours ago; the ten newest, non-bob excluded.

\set ON_ERROR_STOP on
set client_min_messages to warning;

begin;

-- ------------------------------------------------------------ fixtures
-- Only runs when the three views exist. Missing views mean the red run: leave
-- the data alone and let M1 fail on the missing view.

reset role;

do $$
declare
  v_today date := (now() at time zone 'America/Denver')::date;
begin
  if to_regclass('wpa.v_today_tasks') is null
     or to_regclass('wpa.v_review_inbox') is null
     or to_regclass('wpa.v_bob_activity') is null then
    return;
  end if;

  insert into wpa.wpa_businesses (id, name, lifecycle_stage) values
    ('dash-t1', 'Acme Co', 'client'),
    ('dash-t2', 'Beta LLC', 'client')
  on conflict (id) do update set name = excluded.name;

  insert into wpa.wpa_contracts (id, business_id, monthly_revenue, status) values
    (9001, 'dash-t2', 0, 'active')
  on conflict (id) do update set business_id = excluded.business_id;

  delete from wpa.wpa_tasks where id between 1001 and 1012;

  insert into wpa.wpa_tasks
    (id, title, status, due_date, business_id, contract_id, is_template, updated_at)
  values
    (1001, 'Overdue report', 'todo', v_today - 3, 'dash-t1', null, false, now()),
    (1002, 'Due today call', 'in_progress', v_today, null, 9001, false, now()),
    (1003, 'Blocked today', 'blocked', v_today, 'dash-t1', 9001, false, now()),
    (1011, 'No company today', 'todo', v_today, null, null, false, now()),
    (1004, 'Due tomorrow', 'todo', v_today + 1, 'dash-t1', null, false, now()),
    (1005, 'Done yesterday', 'done', v_today - 1, 'dash-t1', null, false, now()),
    (1006, 'Recurring template', 'todo', v_today - 5, 'dash-t1', null, true, now()),
    (1010, 'No due date', 'todo', null, 'dash-t1', null, false, now()),
    (1007, 'Review me', 'review', null, 'dash-t1', null, false, now() - interval '2 days'),
    (1008, 'Review too', 'review', null, null, 9001, false, now() - interval '1 day'),
    (1009, 'Oldest review', 'review', null, 'dash-t1', null, false, now() - interval '10 days'),
    (1012, 'Review template', 'review', null, 'dash-t1', null, true, now() - interval '30 days');

  delete from wpa.wpa_activity where actor in ('bob', 'dash-human');

  insert into wpa.wpa_activity (business_id, type, summary, occurred_at, created_at, actor)
  select
    case when n % 3 = 0 then null else 'dash-t1' end,
    case when n = 7 then 'stage_change' else 'call' end,
    'Bob call ' || n,
    now() - make_interval(hours => n),
    now() - make_interval(hours => n),
    'bob'
  from generate_series(1, 12) as n;

  -- occurred_at missing: happened_at must fall back to created_at, and this
  -- row is the newest, so it sorts first.
  insert into wpa.wpa_activity (business_id, type, summary, occurred_at, created_at, actor)
  values (null, 'note', 'Bob fell back', null, now(), 'bob');

  -- Newest row of all, but not Bob: it must not appear.
  insert into wpa.wpa_activity (business_id, type, summary, occurred_at, created_at, actor)
  values ('dash-t1', 'email', 'Not Bob', now() + interval '1 minute',
          now() + interval '1 minute', 'dash-human');
end $$;

-- ------------------------------------------------------------------- M1
-- Today's tasks: open tasks due today or earlier, oldest due date first. The
-- tomorrow task, the done task, the template, the task with no due date and
-- both review tasks are absent.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_ids int[];
  v_due date[];
begin
  select count(*) into v_rows from wpa.v_today_tasks;
  if v_rows <> 4 then
    raise exception 'M1: % today rows, expected 4', v_rows;
  end if;

  select array_agg(task_id order by due_date, task_id),
         array_agg(due_date order by due_date, task_id)
    into v_ids, v_due
  from wpa.v_today_tasks;

  if v_ids is distinct from array[1001, 1002, 1003, 1011] then
    raise exception 'M1: task ids read as %, expected oldest due date first', v_ids;
  end if;

  if v_due[1] is distinct from (now() at time zone 'America/Denver')::date - 3 then
    raise exception 'M1: first due date read as %, expected today - 3', v_due[1];
  end if;
end $$;
\echo ok: M1

-- ------------------------------------------------------------------- M2
-- days_overdue is 0 for a task due today and whole days for an overdue one.
-- company_name comes from the direct business link first, then the contract
-- link, and is null when the task has no company at all.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_days int[];
  v_names text[];
  v_status text[];
begin
  select array_agg(days_overdue order by due_date, task_id),
         array_agg(company_name order by due_date, task_id),
         array_agg(status order by due_date, task_id)
    into v_days, v_names, v_status
  from wpa.v_today_tasks;

  if v_days is distinct from array[3, 0, 0, 0] then
    raise exception 'M2: days_overdue read as %, expected {3,0,0,0}', v_days;
  end if;

  if v_names is distinct from array['Acme Co', 'Beta LLC', 'Acme Co', null] then
    raise exception 'M2: company names read as %, expected direct link then contract then null', v_names;
  end if;

  if v_status is distinct from array['todo', 'in_progress', 'blocked', 'todo'] then
    raise exception 'M2: statuses read as %, expected open statuses', v_status;
  end if;
end $$;
\echo ok: M2

-- ------------------------------------------------------------------- M3
-- Review inbox: tasks in review status, oldest updated_at first, with the
-- company name when linked. The review template is absent.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_ids int[];
  v_names text[];
  v_entered timestamptz[];
begin
  select count(*) into v_rows from wpa.v_review_inbox;
  if v_rows <> 3 then
    raise exception 'M3: % review rows, expected 3', v_rows;
  end if;

  select array_agg(task_id order by entered_review_at, task_id),
         array_agg(company_name order by entered_review_at, task_id),
         array_agg(entered_review_at order by entered_review_at, task_id)
    into v_ids, v_names, v_entered
  from wpa.v_review_inbox;

  if v_ids is distinct from array[1009, 1007, 1008] then
    raise exception 'M3: review ids read as %, expected oldest update first', v_ids;
  end if;

  if v_names is distinct from array['Acme Co', 'Acme Co', 'Beta LLC'] then
    raise exception 'M3: review companies read as %, expected direct then contract', v_names;
  end if;

  if v_entered[1] is distinct from now() - interval '10 days' then
    raise exception 'M3: first entered_review_at read as %, expected the ten-day-old update', v_entered[1];
  end if;
end $$;
\echo ok: M3

-- ------------------------------------------------------------------- M4
-- Bob activity: the ten newest rows by happened_at, which is
-- coalesce(occurred_at, created_at). The null-occurred_at row comes first.
-- The newer non-bob row and the three oldest bob rows are absent.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_rows int;
  v_summaries text[];
  v_types text[];
  v_times timestamptz[];
begin
  select count(*) into v_rows from wpa.v_bob_activity;
  if v_rows <> 10 then
    raise exception 'M4: % bob rows, expected 10', v_rows;
  end if;

  select array_agg(summary order by happened_at desc, activity_id desc),
         array_agg(type order by happened_at desc, activity_id desc),
         array_agg(happened_at order by happened_at desc, activity_id desc)
    into v_summaries, v_types, v_times
  from wpa.v_bob_activity;

  if v_summaries[1] is distinct from 'Bob fell back' then
    raise exception 'M4: first summary read as %, expected the occurred_at fallback', v_summaries[1];
  end if;
  if v_summaries[2] is distinct from 'Bob call 1' then
    raise exception 'M4: second summary read as %, expected the one-hour-old row', v_summaries[2];
  end if;
  if v_summaries[10] is distinct from 'Bob call 9' then
    raise exception 'M4: last summary read as %, expected Bob call 9', v_summaries[10];
  end if;
  if 'Not Bob' = any(v_summaries) then
    raise exception 'M4: a non-bob row was read';
  end if;
  if v_types[8] is distinct from 'stage_change' then
    raise exception 'M4: type at position 8 read as %, expected stage_change', v_types[8];
  end if;
  if v_times[1] < v_times[10] then
    raise exception 'M4: rows are not newest first';
  end if;
end $$;
\echo ok: M4

-- ------------------------------------------------------------------- M5
-- The three views read wpa only, so a signed-in user who is not a books
-- member still sees them. No books gate, no empty card for a non-member.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_today int;
  v_review int;
  v_bob int;
begin
  select count(*) into v_today from wpa.v_today_tasks;
  if v_today <> 4 then
    raise exception 'M5: non-member read % today rows, expected 4', v_today;
  end if;

  select count(*) into v_review from wpa.v_review_inbox;
  if v_review <> 3 then
    raise exception 'M5: non-member read % review rows, expected 3', v_review;
  end if;

  select count(*) into v_bob from wpa.v_bob_activity;
  if v_bob <> 10 then
    raise exception 'M5: non-member read % bob rows, expected 10', v_bob;
  end if;
end $$;
\echo ok: M5

-- ------------------------------------------------------------------- M6
-- anon is refused on all three views.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
declare
  v_view text;
begin
  foreach v_view in array array[
    'wpa.v_today_tasks',
    'wpa.v_review_inbox',
    'wpa.v_bob_activity'
  ] loop
    begin
      execute format('select 1 from %s limit 1', v_view);
      raise exception 'M6: anon read %', v_view;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
end $$;
\echo ok: M6

-- ------------------------------------------------------------------- M7
-- Object shape survives a second apply: exactly three views, all security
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
    and c.relname in ('v_today_tasks', 'v_review_inbox', 'v_bob_activity');

  if v_total <> 3 then
    raise exception 'M7: expected 3 today views, found %', v_total;
  end if;
  if v_not_invoker <> 0 then
    raise exception 'M7: % today view(s) are not security invoker', v_not_invoker;
  end if;

  foreach v_view in array array[
    'wpa.v_today_tasks',
    'wpa.v_review_inbox',
    'wpa.v_bob_activity'
  ] loop
    if not has_table_privilege('authenticated', v_view, 'select') then
      raise exception 'M7: authenticated cannot select %', v_view;
    end if;
    if has_table_privilege('anon', v_view, 'select') then
      raise exception 'M7: anon can select %', v_view;
    end if;
  end loop;
end $$;
\echo ok: M7

rollback;
