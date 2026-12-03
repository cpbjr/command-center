-- Dashboard D3a: outreach widget sources.
-- Additive in effect. The one function this file owns is dropped and recreated
-- (a later migration widens its return table); every other object is additive.
-- Safe to apply twice.
--
-- Two objects:
--   wpa.f_weekly_outreach(from_date, to_date)  first touches and all touches,
--                                              one row per Denver Monday week
--   wpa.f_appointments(from_date, to_date)     appointments booked, one row
--                                              per Denver Monday week
--
-- A touch is an activity of type call, email, text or appointment. A first
-- touch is the earliest touch a company has: it counts in the week it landed
-- and never again. A company touched before the window therefore adds to
-- total_touches but not to first_touches.
--
-- Weeks are America/Denver and Monday-start. The bounds may be any date, not
-- only a Monday: activity is clamped to [from_date, to_date] by its Denver
-- calendar date, and every week in the span is returned even when it is empty,
-- so a card can print a full row of weeks.
--
-- Both functions are security_invoker, so the caller's row security decides
-- what they read. They are revoked from public and anon, granted to
-- authenticated.

begin;

-- 1. weekly outreach: first touches and total touches per Denver Monday week.
-- Dropped before create so this file still replays cleanly after a later
-- migration (D7) widens the return table.
drop function if exists wpa.f_weekly_outreach(date, date);

create or replace function wpa.f_weekly_outreach(
  from_date date,
  to_date date
)
returns table (
  week_start date,
  first_touches int,
  total_touches int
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
      coalesce(a.occurred_at, a.created_at) as touched_at,
      (coalesce(a.occurred_at, a.created_at) at time zone 'America/Denver')::date as local_date
    from wpa.wpa_activity a
    where a.type in ('call', 'email', 'text', 'appointment')
      and coalesce(a.occurred_at, a.created_at) is not null
  ),
  in_window as (
    select
      t.business_id,
      date_trunc('week', t.local_date)::date as week_start
    from touches t
    where t.local_date between from_date and to_date
  ),
  -- One first touch per company: the earliest touch it ever had. The week is
  -- the Denver week of that touch. Clamped by the touch's own Denver date, so
  -- a partial window never picks up a touch from before from_date.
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
  )
  select
    w.week_start,
    coalesce(f.first_touches, 0)::int as first_touches,
    coalesce(t.total_touches, 0)::int as total_touches
  from weeks w
  left join firsts_in_window f on f.week_start = w.week_start
  left join totals_in_window t on t.week_start = w.week_start
  order by w.week_start;
$$;

revoke all on function wpa.f_weekly_outreach(date, date) from public;
revoke all on function wpa.f_weekly_outreach(date, date) from anon;
grant execute on function wpa.f_weekly_outreach(date, date) to authenticated;

-- 2. appointments booked per Denver Monday week. The date of an appointment
-- activity is coalesce(occurred_at, scheduled_for, created_at), so a booking
-- logged without occurred_at still lands on its scheduled date.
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
    where a.type = 'appointment'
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

commit;
