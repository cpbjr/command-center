-- Dashboard D5: today widget sources.
-- Additive only. Nothing dropped, nothing rewritten. Safe to apply twice.
--
-- Three views:
--   wpa.v_today_tasks   open tasks due today or earlier, oldest due first
--   wpa.v_review_inbox  tasks in review, oldest update first
--   wpa.v_bob_activity  the ten newest activity rows where actor is 'bob'
--
-- All three are security_invoker, so the caller's own row security decides what
-- they read. They read wpa only, never books, so every signed-in user sees
-- them: select to authenticated, nothing for anon or public.
--
-- Definitions, fixed by the dashboard plan:
--   open    = status is not 'done'. The live check allows todo, in_progress,
--             blocked, review and done.
--   today   = (now() at time zone 'America/Denver')::date, never the session
--             time zone, so the window is Christopher's calendar.
--   due     = due_date on or before today. days_overdue is today - due_date,
--             so a task due today reads 0.
--   company = the direct business link first, then the legacy contract link,
--             the same precedence as taskCompany() in the app.
--   review  = entered on updated_at, the column wpa_tasks actually has.
--
-- Templates are left out of both task views: the app's task lists always
-- filter is_template, and a recurring template is not a task due today.

begin;

-- 1. today's tasks. A task with no due date is not due today.
create or replace view wpa.v_today_tasks
with (security_invoker = true) as
select
  t.id as task_id,
  t.title,
  t.status,
  t.due_date,
  (((now() at time zone 'America/Denver')::date) - t.due_date)::int as days_overdue,
  coalesce(b.name, cb.name) as company_name
from wpa.wpa_tasks t
left join wpa.wpa_businesses b on b.id = t.business_id
left join wpa.wpa_contracts c on c.id = t.contract_id
left join wpa.wpa_businesses cb on cb.id = c.business_id
where coalesce(t.is_template, false) = false
  and t.status <> 'done'
  and t.due_date is not null
  and t.due_date <= (now() at time zone 'America/Denver')::date
order by t.due_date asc, t.id asc;

revoke all on wpa.v_today_tasks from public;
revoke all on wpa.v_today_tasks from anon;
grant select on wpa.v_today_tasks to authenticated;

-- 2. review inbox. updated_at is when the task last changed, and a task in
-- review has not advanced since, so it stands in for when review started.
create or replace view wpa.v_review_inbox
with (security_invoker = true) as
select
  t.id as task_id,
  t.title,
  coalesce(b.name, cb.name) as company_name,
  t.updated_at as entered_review_at
from wpa.wpa_tasks t
left join wpa.wpa_businesses b on b.id = t.business_id
left join wpa.wpa_contracts c on c.id = t.contract_id
left join wpa.wpa_businesses cb on cb.id = c.business_id
where coalesce(t.is_template, false) = false
  and t.status = 'review'
order by t.updated_at asc, t.id asc;

revoke all on wpa.v_review_inbox from public;
revoke all on wpa.v_review_inbox from anon;
grant select on wpa.v_review_inbox to authenticated;

-- 3. Bob activity. happened_at is coalesce(occurred_at, created_at), so a row
-- logged without an occurred_at still has a time. activity_id breaks a tie.
create or replace view wpa.v_bob_activity
with (security_invoker = true) as
select
  a.id as activity_id,
  a.type,
  a.summary,
  a.business_id,
  coalesce(a.occurred_at, a.created_at) as happened_at
from wpa.wpa_activity a
where a.actor = 'bob'
order by coalesce(a.occurred_at, a.created_at) desc, a.id desc
limit 10;

revoke all on wpa.v_bob_activity from public;
revoke all on wpa.v_bob_activity from anon;
grant select on wpa.v_bob_activity to authenticated;

commit;
