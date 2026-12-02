-- Dashboard D2: CRM widget sources.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
--
-- Three objects:
--   wpa.v_stage_board                    plain totals, one row per stage present
--   wpa.f_stage_movement(from_ts, to_ts) stage moves inside a time window
--   wpa.f_quiet_leads(days)              open leads with no recent touch
--
-- All three are security_invoker, so the caller's row security decides what
-- they read. A view cannot carry row security policies of its own, so the
-- grant is the access rule on the view: select to authenticated, nothing for
-- anon or public. The functions are revoked from public and anon, granted to
-- authenticated.

begin;

-- 1. stage board: one row per lifecycle stage that has at least one company.
create or replace view wpa.v_stage_board
with (security_invoker = true) as
select
  b.lifecycle_stage::text as stage,
  count(*)::int as company_count
from wpa.wpa_businesses b
group by b.lifecycle_stage;

revoke all on wpa.v_stage_board from public;
revoke all on wpa.v_stage_board from anon;
grant select on wpa.v_stage_board to authenticated;

-- 2. stage movement: history rows inside [from_ts, to_ts], newest first.
-- Reads only wpa_stage_history, never parsed activity text.
create or replace function wpa.f_stage_movement(
  from_ts timestamptz,
  to_ts timestamptz
)
returns table (
  business_id text,
  business_name text,
  from_stage text,
  to_stage text,
  changed_at timestamptz
)
language sql
stable
security invoker
as $$
  select
    h.business_id,
    b.name as business_name,
    h.from_stage,
    h.to_stage,
    h.changed_at
  from wpa.wpa_stage_history h
  join wpa.wpa_businesses b on b.id = h.business_id
  where h.changed_at >= from_ts
    and h.changed_at <= to_ts
  order by h.changed_at desc, b.name asc, h.business_id asc;
$$;

revoke all on function wpa.f_stage_movement(timestamptz, timestamptz) from public;
revoke all on function wpa.f_stage_movement(timestamptz, timestamptz) from anon;
grant execute on function wpa.f_stage_movement(timestamptz, timestamptz) to authenticated;

-- 3. quiet leads: open stages only (identified, new_prospect, lead). The last
-- touch is the newest call, email or text by coalesce(occurred_at, created_at).
-- A company with no touch is quiet too, and sorts last because its
-- days_quiet is null.
create or replace function wpa.f_quiet_leads(days int)
returns table (
  business_id text,
  business_name text,
  stage text,
  last_touch timestamptz,
  days_quiet int
)
language sql
stable
security invoker
as $$
  with touches as (
    select
      a.business_id,
      max(coalesce(a.occurred_at, a.created_at)) as last_touch
    from wpa.wpa_activity a
    where a.type in ('call', 'email', 'text')
    group by a.business_id
  ),
  quiet as (
    select
      b.id as business_id,
      b.name as business_name,
      b.lifecycle_stage::text as stage,
      t.last_touch,
      case
        when t.last_touch is null then null
        else floor(extract(epoch from (now() - t.last_touch)) / 86400)::int
      end as days_quiet
    from wpa.wpa_businesses b
    left join touches t on t.business_id = b.id
    where b.lifecycle_stage in ('identified', 'new_prospect', 'lead')
      and (
        t.last_touch is null
        or t.last_touch < now() - make_interval(days => days)
      )
  )
  select q.business_id, q.business_name, q.stage, q.last_touch, q.days_quiet
  from quiet q
  order by q.days_quiet desc nulls last, q.business_name asc, q.business_id asc;
$$;

revoke all on function wpa.f_quiet_leads(int) from public;
revoke all on function wpa.f_quiet_leads(int) from anon;
grant execute on function wpa.f_quiet_leads(int) to authenticated;

commit;
