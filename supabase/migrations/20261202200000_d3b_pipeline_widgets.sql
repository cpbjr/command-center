-- Dashboard D3b: pipeline widget sources.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
--
-- Three views:
--   wpa.v_lead_sources    one row per distinct non-empty lead source
--   wpa.v_sales_cycle     one row: average days from first touch to appointment
--                         and to client, plus the company counts behind them
--   wpa.v_pipeline_value  one row per open stage, with the estimated value
--
-- All three are security_invoker, so the caller's row security decides what they
-- read. A view cannot carry row security policies of its own, so the grant is
-- the access rule: select to authenticated, nothing for anon or public.
--
-- A touch is an activity of type call, email, text or appointment, dated by
-- coalesce(occurred_at, scheduled_for, created_at). Day gaps use the Denver
-- calendar date, so a late-evening touch does not count as the next day.

begin;

-- 1. lead sources: companies per source, and how many of them are clients.
-- A relationship_ended company counts in companies but not clients.
create or replace view wpa.v_lead_sources
with (security_invoker = true) as
select
  btrim(b.lead_source) as source,
  count(*)::int as companies,
  count(*) filter (where b.lifecycle_stage = 'client')::int as clients
from wpa.wpa_businesses b
where b.lead_source is not null
  and btrim(b.lead_source) <> ''
group by btrim(b.lead_source)
order by btrim(b.lead_source);

revoke all on wpa.v_lead_sources from public;
revoke all on wpa.v_lead_sources from anon;
grant select on wpa.v_lead_sources to authenticated;

-- 2. sales cycle: one row, null when there is no data for a measure.
-- The appointment measure joins each company's earliest appointment to its
-- earliest touch. The client measure does the same with the first history row
-- whose to_stage is client. A company with no touch does not enter either
-- average, but it still counts in the total it belongs to.
create or replace view wpa.v_sales_cycle
with (security_invoker = true) as
with touches as (
  select
    a.business_id,
    coalesce(a.occurred_at, a.scheduled_for, a.created_at) as touched_at
  from wpa.wpa_activity a
  where a.type in ('call', 'email', 'text', 'appointment')
    and a.business_id is not null
    and coalesce(a.occurred_at, a.scheduled_for, a.created_at) is not null
),
first_touch as (
  select t.business_id, min(t.touched_at) as touched_at
  from touches t
  group by t.business_id
),
appointments as (
  select
    a.business_id,
    min(coalesce(a.occurred_at, a.scheduled_for, a.created_at)) as appointed_at
  from wpa.wpa_activity a
  where a.type = 'appointment'
    and a.business_id is not null
    and coalesce(a.occurred_at, a.scheduled_for, a.created_at) is not null
  group by a.business_id
),
client_arrivals as (
  select h.business_id, min(h.changed_at) as arrived_at
  from wpa.wpa_stage_history h
  where h.to_stage = 'client'
  group by h.business_id
),
appointment_days as (
  select
    ((ap.appointed_at at time zone 'America/Denver')::date
      - (ft.touched_at at time zone 'America/Denver')::date)::numeric as days
  from appointments ap
  join first_touch ft on ft.business_id = ap.business_id
),
client_days as (
  select
    ((ca.arrived_at at time zone 'America/Denver')::date
      - (ft.touched_at at time zone 'America/Denver')::date)::numeric as days
  from client_arrivals ca
  join first_touch ft on ft.business_id = ca.business_id
)
select
  (select avg(d.days) from appointment_days d) as avg_days_to_appointment,
  (select avg(d.days) from client_days d) as avg_days_to_client,
  (select count(*) from appointments)::int as companies_with_appointment,
  (select count(*) from client_arrivals)::int as companies_to_client;

revoke all on wpa.v_sales_cycle from public;
revoke all on wpa.v_sales_cycle from anon;
grant select on wpa.v_sales_cycle to authenticated;

-- 3. pipeline value: one row for each open stage, even when it is empty, so a
-- card can print a stable three-row table. The sum is null when every company
-- in the stage has a null estimate.
create or replace view wpa.v_pipeline_value
with (security_invoker = true) as
with stages (stage, position) as (
  values
    ('identified', 1),
    ('new_prospect', 2),
    ('lead', 3)
)
select
  s.stage,
  count(b.id)::int as companies,
  sum(b.est_monthly_value) as est_monthly_value
from stages s
left join wpa.wpa_businesses b on b.lifecycle_stage::text = s.stage
group by s.stage, s.position
order by s.position;

revoke all on wpa.v_pipeline_value from public;
revoke all on wpa.v_pipeline_value from anon;
grant select on wpa.v_pipeline_value to authenticated;

commit;
