-- Dashboard D0a checks. Closed list. One named check each.
-- User A is a books member. User B is not.
-- This file must run before the migration (A1 fails on wpa_activity_type_check)
-- and twice after it (every check passes again).

\set ON_ERROR_STOP on
set client_min_messages to warning;

-- ---------------------------------------------------------------- fixtures
-- Shape-only fixtures. Nothing here touches a table the migration creates,
-- so the pre-migration (red) run fails in A1 for the real reason.

insert into books.members (user_id, role)
values ('11111111-1111-1111-1111-111111111111', 'owner')
on conflict (user_id) do update set role = excluded.role;

delete from books.members where user_id = '22222222-2222-2222-2222-222222222222';

insert into wpa.wpa_businesses (id, name, lifecycle_stage) values
  ('dash-b1', 'Dash B1', 'lead'),
  ('dash-b2', 'Dash B2', 'lead'),
  ('dash-backfill', 'Dash Backfill', 'identified')
on conflict (id) do nothing;

-- Backfill fixtures must exist before the migration is applied.
-- Idempotent: three rows total, one per summary, no matter how often this runs.
insert into wpa.wpa_activity (business_id, type, summary, occurred_at, actor)
select v.business_id, 'stage_change', v.summary, v.occurred_at, 'seed'
from (values
  ('dash-backfill', 'Stage moved to lead',         timestamptz '2026-11-01 09:00:00+00'),
  ('dash-backfill', 'Stage moved to new_prospect', timestamptz '2026-11-02 09:00:00+00'),
  ('dash-backfill', 'Stage moved to prospect',     timestamptz '2026-11-03 09:00:00+00')
) as v(business_id, summary, occurred_at)
where not exists (
  select 1 from wpa.wpa_activity a
  where a.business_id = v.business_id
    and a.type = 'stage_change'
    and a.summary = v.summary
);

-- ------------------------------------------------------------------- A1
-- An appointment activity with scheduled_for inserts and reads back.
-- Red reason: the first insert carries no scheduled_for, so before the
-- migration it fails on wpa_activity_type_check, not on a missing column.
-- scheduled_for only exists after the migration.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_check_id int;
  v_id int;
  v_when timestamptz := timestamptz '2026-12-05 15:30:00+00';
  v_type text;
  v_back timestamptz;
begin
  -- Proves the live type check now allows appointment.
  insert into wpa.wpa_activity (business_id, type, summary)
  values ('dash-b1', 'appointment', 'dash-a1 check appointment')
  returning id into v_check_id;

  -- Proves scheduled_for exists, stores, and reads back.
  insert into wpa.wpa_activity (business_id, type, summary, scheduled_for)
  values ('dash-b1', 'appointment', 'dash-a1 appointment', v_when)
  returning id into v_id;

  select a.type, a.scheduled_for into v_type, v_back
  from wpa.wpa_activity a where a.id = v_id;

  if v_type is distinct from 'appointment' then
    raise exception 'A1: type read back as %', v_type;
  end if;
  if v_back is distinct from v_when then
    raise exception 'A1: scheduled_for read back as %, expected %', v_back, v_when;
  end if;
end $$;
\echo ok: A1

-- ------------------------------------------------------------------- A2
-- A bogus type is still refused, and all seven old types still insert.

reset role;
delete from wpa.wpa_activity where summary like 'dash-a2 %';
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_type text;
  v_cnt int;
begin
  begin
    insert into wpa.wpa_activity (business_id, type, summary)
    values ('dash-b1', 'bogus', 'dash-a2 bogus');
    raise exception 'A2: type bogus was accepted';
  exception when check_violation then
    null;
  end;

  foreach v_type in array array['call', 'email', 'meeting', 'text', 'action', 'note', 'stage_change'] loop
    insert into wpa.wpa_activity (business_id, type, summary)
    values ('dash-b1', v_type, 'dash-a2 ' || v_type);
  end loop;

  select count(*) into v_cnt
  from wpa.wpa_activity
  where business_id = 'dash-b1'
    and summary like 'dash-a2 %';
  if v_cnt <> 7 then
    raise exception 'A2: expected 7 old-type rows, got %', v_cnt;
  end if;
end $$;
\echo ok: A2

-- ------------------------------------------------------------------- B1
-- A stage change writes exactly one history row and sets stage_changed_at.
-- The live updated_at trigger still fires next to the new stage-history trigger.

reset role;
update wpa.wpa_businesses set lifecycle_stage = 'lead' where id = 'dash-b1';
update wpa.wpa_businesses set stage_changed_at = null where id = 'dash-b1';
delete from wpa.wpa_stage_history where business_id = 'dash-b1';
select set_config(
  'wpa.b1_updated_before',
  (select b.updated_at::text from wpa.wpa_businesses b where b.id = 'dash-b1'),
  false
);

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cnt int;
  v_from text;
  v_to text;
  v_changed timestamptz;
  v_stage_at timestamptz;
  v_before timestamptz := current_setting('wpa.b1_updated_before')::timestamptz;
  v_updated timestamptz;
begin
  update wpa.wpa_businesses set lifecycle_stage = 'client' where id = 'dash-b1';

  select count(*) into v_cnt from wpa.wpa_stage_history where business_id = 'dash-b1';
  if v_cnt <> 1 then
    raise exception 'B1: expected exactly 1 history row, got %', v_cnt;
  end if;

  select h.from_stage, h.to_stage, h.changed_at
    into v_from, v_to, v_changed
  from wpa.wpa_stage_history h where h.business_id = 'dash-b1';

  if v_from is distinct from 'lead' then
    raise exception 'B1: from_stage is %, expected lead', v_from;
  end if;
  if v_to is distinct from 'client' then
    raise exception 'B1: to_stage is %, expected client', v_to;
  end if;

  select b.stage_changed_at, b.updated_at into v_stage_at, v_updated
  from wpa.wpa_businesses b where b.id = 'dash-b1';

  if v_stage_at is null then
    raise exception 'B1: stage_changed_at was not set';
  end if;
  if v_changed is distinct from v_stage_at then
    raise exception 'B1: history changed_at % <> stage_changed_at %', v_changed, v_stage_at;
  end if;

  -- Live trg_set_updated_at sets updated_at := now(), so it must equal the
  -- transaction timestamp and must move forward from the prior transaction.
  if v_updated is distinct from now() then
    raise exception 'B1: updated_at % is not now() %, live trigger did not fire', v_updated, now();
  end if;
  if not (v_updated > v_before) then
    raise exception 'B1: updated_at did not move (% -> %)', v_before, v_updated;
  end if;
end $$;
\echo ok: B1

-- ------------------------------------------------------------------- B2
-- Updating another column, or setting the same stage, writes no history row.

reset role;
update wpa.wpa_businesses set lifecycle_stage = 'lead' where id = 'dash-b2';
update wpa.wpa_businesses set stage_changed_at = null where id = 'dash-b2';
delete from wpa.wpa_stage_history where business_id = 'dash-b2';

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cnt int;
  v_stage_at timestamptz;
begin
  update wpa.wpa_businesses set name = 'Dash B2 renamed' where id = 'dash-b2';
  update wpa.wpa_businesses set lifecycle_stage = 'lead' where id = 'dash-b2';

  select count(*) into v_cnt from wpa.wpa_stage_history where business_id = 'dash-b2';
  if v_cnt <> 0 then
    raise exception 'B2: expected 0 history rows, got %', v_cnt;
  end if;

  select b.stage_changed_at into v_stage_at
  from wpa.wpa_businesses b where b.id = 'dash-b2';
  if v_stage_at is not null then
    raise exception 'B2: stage_changed_at changed on a non-stage update';
  end if;
end $$;
\echo ok: B2

-- ------------------------------------------------------------------- B3
-- The one-time backfill: two valid stages in, one invalid word skipped.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_total int;
  v_leads int;
  v_prospects int;
  v_from_null int;
  v_time_mismatch int;
begin
  select count(*), count(*) filter (where h.to_stage = 'lead'),
         count(*) filter (where h.to_stage = 'new_prospect'),
         count(*) filter (where h.from_stage is null),
         count(*) filter (where h.changed_at is distinct from a.occurred_at)
    into v_total, v_leads, v_prospects, v_from_null, v_time_mismatch
  from wpa.wpa_stage_history h
  join wpa.wpa_activity a on a.id = h.source_activity_id
  where a.business_id = 'dash-backfill';

  if v_total <> 2 then
    raise exception 'B3: expected 2 backfilled rows, got %', v_total;
  end if;
  if v_leads <> 1 or v_prospects <> 1 then
    raise exception 'B3: expected one lead and one new_prospect, got % and %', v_leads, v_prospects;
  end if;
  if v_from_null <> 2 then
    raise exception 'B3: expected from_stage null on both rows, got % nulls', v_from_null;
  end if;
  if v_time_mismatch <> 0 then
    raise exception 'B3: changed_at does not match occurred_at on % rows', v_time_mismatch;
  end if;

  if exists (
    select 1 from wpa.wpa_stage_history h
    join wpa.wpa_activity a on a.id = h.source_activity_id
    where a.business_id = 'dash-backfill' and h.to_stage = 'prospect'
  ) then
    raise exception 'B3: the invalid word prospect was backfilled';
  end if;
end $$;
\echo ok: B3

-- ------------------------------------------------------------------- C1
-- Widget layout rows are private to their owner.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cnt int;
begin
  insert into wpa.dashboard_widgets (user_id, widget_key, state, position) values
    ('11111111-1111-1111-1111-111111111111', 'stage_board', 'shown', 1),
    ('11111111-1111-1111-1111-111111111111', 'pnl', 'hidden', 2)
  on conflict (user_id, widget_key) do update
    set state = excluded.state, position = excluded.position;

  select count(*) into v_cnt
  from wpa.dashboard_widgets
  where user_id = '11111111-1111-1111-1111-111111111111'
    and widget_key in ('stage_board', 'pnl');

  if v_cnt <> 2 then
    raise exception 'C1: user A sees % of their 2 widget rows', v_cnt;
  end if;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_cnt int;
  v_aff int;
begin
  select count(*) into v_cnt
  from wpa.dashboard_widgets
  where user_id = '11111111-1111-1111-1111-111111111111';
  if v_cnt <> 0 then
    raise exception 'C1: user B read % of user A''s widget rows', v_cnt;
  end if;

  update wpa.dashboard_widgets set state = 'removed'
  where user_id = '11111111-1111-1111-1111-111111111111';
  get diagnostics v_aff = row_count;
  if v_aff <> 0 then
    raise exception 'C1: user B updated % of user A''s widget rows', v_aff;
  end if;

  delete from wpa.dashboard_widgets
  where user_id = '11111111-1111-1111-1111-111111111111';
  get diagnostics v_aff = row_count;
  if v_aff <> 0 then
    raise exception 'C1: user B deleted % of user A''s widget rows', v_aff;
  end if;

  begin
    insert into wpa.dashboard_widgets (user_id, widget_key, state, position)
    values ('11111111-1111-1111-1111-111111111111', 'mrr', 'shown', 3);
    raise exception 'C1: user B inserted a widget row for user A';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: C1

-- ------------------------------------------------------------------- C2
-- Unknown widget keys are refused by the foreign key.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
begin
  begin
    insert into wpa.dashboard_widgets (user_id, widget_key, state, position)
    values ('22222222-2222-2222-2222-222222222222', 'no_such_widget', 'shown', 1);
    raise exception 'C2: insert with an unknown widget_key succeeded';
  exception when foreign_key_violation then
    null;
  end;
end $$;
\echo ok: C2

-- ------------------------------------------------------------------- D1
-- Targets read for everyone, write for the owner only.

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
declare
  v_cnt int;
  v_calls numeric;
  v_aff int;
begin
  select count(*) into v_cnt from wpa.dashboard_targets;
  if v_cnt <> 3 then
    raise exception 'D1: expected 3 targets for any signed-in user, got %', v_cnt;
  end if;

  select value into v_calls from wpa.dashboard_targets where key = 'weekly_calls';
  if v_calls is distinct from 15 then
    raise exception 'D1: weekly_calls is %, expected 15', v_calls;
  end if;

  begin
    insert into wpa.dashboard_targets (key, value) values ('d1_should_fail', 1);
    raise exception 'D1: user B inserted a target';
  exception when insufficient_privilege then
    null;
  end;

  update wpa.dashboard_targets set value = value + 1 where key = 'weekly_first_touches';
  get diagnostics v_aff = row_count;
  if v_aff <> 0 then
    raise exception 'D1: user B updated % target rows', v_aff;
  end if;

  delete from wpa.dashboard_targets where key = 'weekly_first_touches';
  get diagnostics v_aff = row_count;
  if v_aff <> 0 then
    raise exception 'D1: user B deleted % target rows', v_aff;
  end if;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_aff int;
begin
  update wpa.dashboard_targets set value = 20 where key = 'weekly_first_touches';
  get diagnostics v_aff = row_count;
  if v_aff <> 1 then
    raise exception 'D1: user A updated % target rows, expected 1', v_aff;
  end if;
end $$;
\echo ok: D1

-- ------------------------------------------------------------------- D2
-- The catalog is readable and never writable by a signed-in user.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cnt int;
begin
  select count(*) into v_cnt from wpa.dashboard_widget_catalog;
  if v_cnt <> 18 then
    raise exception 'D2: expected 18 catalog rows, got %', v_cnt;
  end if;

  begin
    insert into wpa.dashboard_widget_catalog
      (widget_key, title, source, agent_description)
    values ('d2_should_fail', 'D2', 'wpa.v_d2', 'Should not land.');
    raise exception 'D2: catalog insert succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update wpa.dashboard_widget_catalog set title = 'changed' where widget_key = 'pnl';
    raise exception 'D2: catalog update succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    delete from wpa.dashboard_widget_catalog where widget_key = 'pnl';
    raise exception 'D2: catalog delete succeeded';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: D2

-- ------------------------------------------------------------------- D3
-- anon is refused on every new table and on both functions.

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'wpa.wpa_stage_history',
    'wpa.dashboard_widget_catalog',
    'wpa.dashboard_targets',
    'wpa.dashboard_widgets'
  ] loop
    begin
      execute format('select 1 from %s limit 1', v_table);
      raise exception 'D3: anon read %', v_table;
    exception when insufficient_privilege then
      null;
    end;
  end loop;

  begin
    perform books.can_read();
    raise exception 'D3: anon executed books.can_read()';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform wpa.is_owner();
    raise exception 'D3: anon executed wpa.is_owner()';
  exception when insufficient_privilege then
    null;
  end;
end $$;
\echo ok: D3

-- ------------------------------------------------------------------- E1
-- books.can_read() is true for a member, false for a non-member, never an error.

reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
begin
  if books.can_read() is not true then
    raise exception 'E1: books.can_read() is not true for a member';
  end if;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;

do $$
begin
  if books.can_read() is not false then
    raise exception 'E1: books.can_read() is not false for a non-member';
  end if;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '', false);
set role authenticated;

do $$
begin
  if books.can_read() is not false then
    raise exception 'E1: books.can_read() is not false with no auth.uid()';
  end if;
end $$;
\echo ok: E1

-- ------------------------------------------------------------------- F1
-- No direct history writes for a signed-in user, while the trigger still writes.

reset role;
update wpa.wpa_businesses set lifecycle_stage = 'lead' where id = 'dash-b2';
update wpa.wpa_businesses set stage_changed_at = null where id = 'dash-b2';
delete from wpa.wpa_stage_history where business_id = 'dash-b2';

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;

do $$
declare
  v_cnt int;
begin
  begin
    insert into wpa.wpa_stage_history (business_id, to_stage)
    values ('dash-b2', 'client');
    raise exception 'F1: authenticated inserted a history row';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update wpa.wpa_stage_history set actor = 'forged' where business_id = 'dash-b2';
    raise exception 'F1: authenticated updated history';
  exception when insufficient_privilege then
    null;
  end;

  begin
    delete from wpa.wpa_stage_history where business_id = 'dash-b2';
    raise exception 'F1: authenticated deleted history';
  exception when insufficient_privilege then
    null;
  end;

  update wpa.wpa_businesses set lifecycle_stage = 'client' where id = 'dash-b2';

  select count(*) into v_cnt from wpa.wpa_stage_history where business_id = 'dash-b2';
  if v_cnt <> 1 then
    raise exception 'F1: trigger wrote % history rows after a stage change', v_cnt;
  end if;
end $$;
\echo ok: F1

-- ------------------------------------------------------------------- G1
-- Second apply leaves one of each object and no duplicate seed or backfill rows.

reset role;

do $$
declare
  v_cnt int;
begin
  select count(*) into v_cnt
  from pg_trigger
  where tgrelid = 'wpa.wpa_businesses'::regclass
    and tgname = 'trg_z_stage_history'
    and not tgisinternal;
  if v_cnt <> 1 then
    raise exception 'G1: expected 1 stage-history trigger, got %', v_cnt;
  end if;

  select count(*) into v_cnt
  from pg_policies
  where schemaname = 'wpa'
    and tablename in (
      'wpa_stage_history',
      'dashboard_widget_catalog',
      'dashboard_targets',
      'dashboard_widgets'
    )
    and policyname in (
      'authenticated_read',
      'dashboard_widget_catalog_read',
      'dashboard_targets_owner_write',
      'dashboard_widgets_own_row'
    );
  if v_cnt <> 4 then
    raise exception 'G1: expected 4 new policies, got %', v_cnt;
  end if;

  select count(*) into v_cnt from wpa.dashboard_widget_catalog;
  if v_cnt <> 18 then
    raise exception 'G1: catalog has % rows after reapply, expected 18', v_cnt;
  end if;

  select count(*) into v_cnt from wpa.dashboard_targets;
  if v_cnt <> 3 then
    raise exception 'G1: targets has % rows after reapply, expected 3', v_cnt;
  end if;

  select count(*) into v_cnt
  from wpa.wpa_stage_history h
  join wpa.wpa_activity a on a.id = h.source_activity_id
  where a.business_id = 'dash-backfill';
  if v_cnt <> 2 then
    raise exception 'G1: backfill has % rows after reapply, expected 2', v_cnt;
  end if;
end $$;
\echo ok: G1
