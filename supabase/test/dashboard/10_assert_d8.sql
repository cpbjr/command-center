-- Dashboard D8 checks: lead_source picklist.
--
-- This file must fail before 20261202610000_d8_lead_source_picklist.sql applies
-- (no constraint, old spellings still in the table) and pass twice after it.
--
-- The fixture rows are inserted before the migration runs. The migration's
-- backfill maps their old spellings, so the same file can assert the mapped
-- values on the next run. A `where not exists` guard keeps the seed safe once
-- the constraint exists, because the rows inserted by the red run are still
-- there. (ON CONFLICT DO NOTHING is not enough: the check constraint is
-- evaluated on the proposed tuple before the conflict is detected.)
-- No transaction wraps the fixtures on purpose: they have to survive into the
-- migration apply. Only the bogus insert is confined to a rolled-back block.

\set ON_ERROR_STOP on
set client_min_messages to warning;

-- ------------------------------------------------------------ fixtures
reset role;

insert into wpa.wpa_businesses (id, name, lifecycle_stage, lead_source)
select v.id, v.name, 'lead'::wpa.lifecycle_stage, v.lead_source
from (values
  ('d8-war-room',      'D8 War Room',      'street_pack_war_room'),
  ('d8-war-room-maps', 'D8 War Room Maps', 'street_pack_war_room_maps'),
  ('d8-dump-mine',     'D8 Dump Mine',     'identified_dump_mine_pilot_01'),
  ('d8-walkhome',      'D8 Walkhome',      'walkhome_canvass'),
  ('d8-warm-intro',    'D8 Warm Intro',    'warm intro'),
  ('d8-maritza',       'D8 Maritza',       'warm_intro_maritza'),
  ('d8-homegrown',     'D8 Homegrown',     'street_pack_homegrown_group'),
  ('d8-existing',      'D8 Existing',      'existing relationship'),
  ('d8-saw',           'D8 Saw',           'saw_in_person'),
  ('d8-event',         'D8 Event',         'event'),
  ('d8-inbound',       'D8 Inbound',       'inbound'),
  ('d8-referral',      'D8 Referral',      'referral'),
  ('d8-null',          'D8 Null',          null)
) as v(id, name, lead_source)
where not exists (
  select 1 from wpa.wpa_businesses b where b.id = v.id
);

-- ------------------------------------------------------------------- D8-1
-- Every old spelling is backfilled to its canonical value, and the row that
-- was already valid is left alone. Red reason: before the migration the rows
-- still carry the old spellings.

reset role;

do $$
declare
  v_bad text;
begin
  select string_agg(format('%s=%s', b.id, coalesce(b.lead_source, '<null>')), ', ')
    into v_bad
  from (values
    ('d8-war-room',      'maps_scan'),
    ('d8-war-room-maps', 'maps_scan'),
    ('d8-dump-mine',     'maps_scan'),
    ('d8-walkhome',      'saw_in_person'),
    ('d8-warm-intro',    'referral'),
    ('d8-maritza',       'referral'),
    ('d8-homegrown',     'referral'),
    ('d8-existing',      'existing_relationship'),
    ('d8-saw',           'saw_in_person')
  ) as expected(id, mapped)
  join wpa.wpa_businesses b on b.id = expected.id
  where b.lead_source is distinct from expected.mapped;

  if v_bad is not null then
    raise exception 'D8-1: backfill missed %', v_bad;
  end if;
end $$;
\echo ok: D8-1

-- ------------------------------------------------------------------- D8-2
-- A value outside the six is rejected with SQLSTATE 23514, and the rejected
-- insert leaves no row behind (the block's subtransaction rolls it back).
-- Red reason: before the migration the insert is accepted.

reset role;

do $$
declare
  v_state text;
  v_landed boolean;
begin
  begin
    insert into wpa.wpa_businesses (id, name, lifecycle_stage, lead_source)
    values ('d8-bogus', 'D8 Bogus', 'lead', 'facebook group');
    v_state := '00000';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;

  if v_state <> '23514' then
    raise exception 'D8-2: bogus insert returned SQLSTATE %, expected 23514', v_state;
  end if;

  select exists (select 1 from wpa.wpa_businesses where id = 'd8-bogus')
    into v_landed;
  if v_landed then
    raise exception 'D8-2: rejected insert left a row behind';
  end if;
end $$;
\echo ok: D8-2

-- ------------------------------------------------------------------- D8-3
-- Null is still allowed. The fixture rows group into exactly the six values
-- plus null, with the expected counts.
-- Red reason: before the migration the group contains old spellings.

reset role;
delete from wpa.wpa_businesses where id = 'd8-null-check';

insert into wpa.wpa_businesses (id, name, lifecycle_stage, lead_source)
values ('d8-null-check', 'D8 Null Check', 'lead', null);

do $$
declare
  v_values text[];
  v_counts text;
  v_maps int;
  v_saw int;
  v_referral int;
  v_existing int;
  v_event int;
  v_inbound int;
  v_nulls int;
begin
  select array_agg(distinct lead_source order by lead_source)
    into v_values
  from wpa.wpa_businesses
  where id like 'd8-%';

  if v_values is distinct from array[
    'event', 'existing_relationship', 'inbound', 'maps_scan', 'referral',
    'saw_in_person', null
  ] then
    raise exception 'D8-3: grouped values are %', v_values;
  end if;

  select count(*) filter (where lead_source = 'maps_scan'),
         count(*) filter (where lead_source = 'saw_in_person'),
         count(*) filter (where lead_source = 'referral'),
         count(*) filter (where lead_source = 'existing_relationship'),
         count(*) filter (where lead_source = 'event'),
         count(*) filter (where lead_source = 'inbound'),
         count(*) filter (where lead_source is null)
    into v_maps, v_saw, v_referral, v_existing, v_event, v_inbound, v_nulls
  from wpa.wpa_businesses
  where id like 'd8-%';

  if v_maps <> 3 or v_saw <> 2 or v_referral <> 4 or v_existing <> 1
     or v_event <> 1 or v_inbound <> 1 or v_nulls <> 2 then
    select format(
      'maps_scan=%s saw_in_person=%s referral=%s existing_relationship=%s event=%s inbound=%s null=%s',
      v_maps, v_saw, v_referral, v_existing, v_event, v_inbound, v_nulls
    ) into v_counts;
    raise exception 'D8-3: counts are %', v_counts;
  end if;
end $$;
\echo ok: D8-3

-- ------------------------------------------------------------------- D8-4
-- One check constraint, exactly the six allowed values, no old spelling, and
-- the column is still nullable.
-- Red reason: before the migration there is no such constraint.

reset role;

do $$
declare
  v_def text;
  v_cnt int;
  v_not_null boolean;
  v_value text;
begin
  select count(*), max(pg_get_constraintdef(c.oid))
    into v_cnt, v_def
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'wpa'
    and t.relname = 'wpa_businesses'
    and c.conname = 'wpa_businesses_lead_source_check'
    and c.contype = 'c';

  if v_cnt <> 1 then
    raise exception 'D8-4: expected 1 lead_source check, got %', v_cnt;
  end if;

  foreach v_value in array array[
    'saw_in_person', 'referral', 'maps_scan', 'event', 'inbound',
    'existing_relationship'
  ] loop
    if position(quote_literal(v_value) in v_def) = 0 then
      raise exception 'D8-4: constraint is missing %: %', v_value, v_def;
    end if;
  end loop;

  foreach v_value in array array[
    'street_pack_war_room', 'street_pack_war_room_maps',
    'identified_dump_mine_pilot_01', 'walkhome_canvass', 'warm intro',
    'warm_intro_maritza', 'street_pack_homegrown_group',
    'existing relationship'
  ] loop
    if position(quote_literal(v_value) in v_def) > 0 then
      raise exception 'D8-4: constraint still allows %: %', v_value, v_def;
    end if;
  end loop;

  select attnotnull into v_not_null
  from pg_attribute
  where attrelid = 'wpa.wpa_businesses'::regclass
    and attname = 'lead_source'
    and not attisdropped;

  if v_not_null is distinct from false then
    raise exception 'D8-4: lead_source NOT NULL is %, expected false', v_not_null;
  end if;
end $$;
\echo ok: D8-4

-- ------------------------------------------------------------------- D8-5
-- The column comment explains all six values.
-- Red reason: before the migration the column has no comment.

reset role;

do $$
declare
  v_comment text;
  v_value text;
begin
  select col_description('wpa.wpa_businesses'::regclass, attnum)
    into v_comment
  from pg_attribute
  where attrelid = 'wpa.wpa_businesses'::regclass
    and attname = 'lead_source'
    and not attisdropped;

  if v_comment is null then
    raise exception 'D8-5: lead_source has no column comment';
  end if;

  foreach v_value in array array[
    'saw_in_person', 'referral', 'maps_scan', 'event', 'inbound',
    'existing_relationship'
  ] loop
    if position(v_value in v_comment) = 0 then
      raise exception 'D8-5: column comment is missing %', v_value;
    end if;
  end loop;
end $$;
\echo ok: D8-5
