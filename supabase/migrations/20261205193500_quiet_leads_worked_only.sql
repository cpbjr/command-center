-- Quiet leads is about companies we have actually worked and then let go cold.
-- It was counting every row in the discovery dump: 2,245 identified businesses
-- have never been contacted, so "quiet for 14 days" says nothing about them, and
-- they buried the 7 real ones. The table now reads leads and new prospects only.
--
-- Same signature, same columns, same order: only the lifecycle filter changes,
-- so the app needs no change. Undo file:
-- undo-20261205193500-quiet-leads-worked-only.sql

CREATE OR REPLACE FUNCTION wpa.f_quiet_leads(days integer)
RETURNS TABLE(business_id text, business_name text, stage text, last_touch timestamp with time zone, days_quiet integer)
LANGUAGE sql
STABLE
AS $function$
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
    where b.lifecycle_stage in ('new_prospect', 'lead')
      and (
        t.last_touch is null
        or t.last_touch < now() - make_interval(days => days)
      )
  )
  select q.business_id, q.business_name, q.stage, q.last_touch, q.days_quiet
  from quiet q
  order by q.days_quiet desc nulls last, q.business_name asc, q.business_id asc;
$function$;
