-- Dashboard follow-up D7: meetings count, and weekly calls.
-- Additive in effect. Safe to apply twice.
--
-- Item 7 (bug): dashboard outreach ignored every meeting. Live activity holds
-- rows of type 'meeting' (8 of them at the time of this fix) and rows of type
-- 'appointment' (0 at the time). Two names exist today because the CRM activity
-- form writes 'appointment' (src/components/shared/ActivityFeed.tsx) while
-- older rows use 'meeting'. Both must count, so the two functions below match
-- both values. The schema type check is left alone on purpose: narrowing it to
-- 'meeting' would make the live activity form fail with a 23514 on every
-- appointment. Normalizing the form to one name is a separate job.
--
-- Item 1: wpa.f_weekly_outreach gains a `calls` column, one count of
-- type = 'call' per Denver Monday week. Every existing column is kept. The
-- weekly_calls target of 15 seeds the calls card; pace to date is derived in
-- the app from the weekdays elapsed in the current Denver week.
--
-- f_weekly_outreach changes its return table, so it is dropped and recreated.
-- Its grants are reapplied below. f_appointments keeps its shape and is only
-- replaced.

begin;

-- 1. weekly outreach: first touches, total touches and calls per Denver Monday
-- week. A touch is a call, email, text, meeting or appointment. First touches
-- and total touches keep their old meaning but now include meetings.
drop function if exists wpa.f_weekly_outreach(date, date);

create function wpa.f_weekly_outreach(
  from_date date,
  to_date date
)
returns table (
  week_start date,
  first_touches int,
  total_touches int,
  calls int
)
language sql
stable
security invoker
as $$
  with weeks as (
    select gs::date as week_start
    from generate_series(
      date_trunc('week', from_date)::date,
      date_trunc('week', to_date)::date,
      interval '7 days'
    ) as gs
  ),
  touches as (
    select
      a.business_id,
      a.type,
      coalesce(a.occurred_at, a.created_at) as touched_at,
      (coalesce(a.occurred_at, a.created_at) at time zone 'America/Denver')::date as local_date
    from wpa.wpa_activity a
    where a.type in ('call', 'email', 'text', 'meeting', 'appointment')
      and coalesce(a.occurred_at, a.created_at) is not null
  ),
  in_window as (
    select
      t.business_id,
      t.type,
      date_trunc('week', t.local_date)::date as week_start
    from touches t
    where t.local_date between from_date and to_date
  ),
  -- One first touch per company: the earliest touch it ever had, either name
  -- for a meeting included.
  firsts as (
    select distinct on (t.business_id)
      t.business_id,
      t.local_date,
      date_trunc('week', t.local_date)::date as week_start
    from touches t
    where t.business_id is not null
    order by t.business_id, t.touched_at asc
  ),
  firsts_in_window as (
    select
      f.week_start,
      count(*)::int as first_touches
    from firsts f
    where f.local_date between from_date and to_date
    group by f.week_start
  ),
  totals_in_window as (
    select
      i.week_start,
      count(*)::int as total_touches
    from in_window i
    group by i.week_start
  ),
  calls_in_window as (
    select
      i.week_start,
      count(*)::int as calls
    from in_window i
    where i.type = 'call'
    group by i.week_start
  )
  select
    w.week_start,
    coalesce(f.first_touches, 0)::int as first_touches,
    coalesce(t.total_touches, 0)::int as total_touches,
    coalesce(c.calls, 0)::int as calls
  from weeks w
  left join firsts_in_window f on f.week_start = w.week_start
  left join totals_in_window t on t.week_start = w.week_start
  left join calls_in_window c on c.week_start = w.week_start
  order by w.week_start;
$$;

revoke all on function wpa.f_weekly_outreach(date, date) from public;
revoke all on function wpa.f_weekly_outreach(date, date) from anon;
grant execute on function wpa.f_weekly_outreach(date, date) to authenticated;

-- 2. appointments booked per Denver Monday week. Both names for a meeting
-- count. The date is coalesce(occurred_at, scheduled_for, created_at), so a
-- booking logged without occurred_at still lands on its scheduled date.
create or replace function wpa.f_appointments(
  from_date date,
  to_date date
)
returns table (
  week_start date,
  appointments int
)
language sql
stable
security invoker
as $$
  with weeks as (
    select gs::date as week_start
    from generate_series(
      date_trunc('week', from_date)::date,
      date_trunc('week', to_date)::date,
      interval '7 days'
    ) as gs
  ),
  booked as (
    select
      date_trunc(
        'week',
        (coalesce(a.occurred_at, a.scheduled_for, a.created_at) at time zone 'America/Denver')::date
      )::date as week_start
    from wpa.wpa_activity a
    where a.type in ('meeting', 'appointment')
      and coalesce(a.occurred_at, a.scheduled_for, a.created_at) is not null
      and (coalesce(a.occurred_at, a.scheduled_for, a.created_at) at time zone 'America/Denver')::date
            between from_date and to_date
  ),
  counts as (
    select b.week_start, count(*)::int as appointments
    from booked b
    group by b.week_start
  )
  select
    w.week_start,
    coalesce(c.appointments, 0)::int as appointments
  from weeks w
  left join counts c on c.week_start = w.week_start
  order by w.week_start;
$$;

revoke all on function wpa.f_appointments(date, date) from public;
revoke all on function wpa.f_appointments(date, date) from anon;
grant execute on function wpa.f_appointments(date, date) to authenticated;

-- 3. calls card target: three calls on each of five weekdays.
insert into wpa.dashboard_targets (key, value) values
  ('weekly_calls', 15)
on conflict (key) do nothing;

commit;
