-- Dashboard D8: lead_source picklist.
-- Additive in effect. Safe to apply twice.
--
-- The live table is wpa.wpa_businesses (renamed from wpa.businesses on
-- 2026-03-05). wpa_businesses_with_score selects b.*, so the column is already
-- visible to the app through the view; no view change is needed here.
--
-- Live baseline Bob read on 2026-12-02, before this migration:
--   1925 businesses, 1898 with a null lead_source, 27 populated.
--   street_pack_war_room 13, walkhome_canvass 6, warm intro 2,
--   existing relationship 1, saw_in_person 1, identified_dump_mine_pilot_01 1,
--   street_pack_homegrown_group 1, street_pack_war_room_maps 1,
--   warm_intro_maritza 1.
-- That is nine spellings for six real things. The backfill below rewrites the
-- 27 populated rows onto the six canonical values and touches nothing else:
-- the 1898 null rows stay null, and the one already-canonical saw_in_person row
-- is not updated.
--
-- Order: backfill first, then the constraint, so the constraint never sees an
-- old spelling. The constraint is dropped before it is added, which keeps a
-- second apply to exactly one constraint.

begin;

-- 1. Backfill: nine live spellings -> six canonical values.
--
-- street_pack_homegrown_group came from a Facebook group post, not a personal
-- introduction. The closest allowed value is referral: a community source
-- pointed us at the business. It is not existing_relationship, because White
-- Pine had no relationship with the business before that post.
update wpa.wpa_businesses
set lead_source = case lead_source
  when 'street_pack_war_room'              then 'maps_scan'
  when 'street_pack_war_room_maps'         then 'maps_scan'
  when 'identified_dump_mine_pilot_01'     then 'maps_scan'
  when 'walkhome_canvass'                  then 'saw_in_person'
  when 'warm intro'                        then 'referral'
  when 'warm_intro_maritza'                then 'referral'
  when 'street_pack_homegrown_group'       then 'referral'
  when 'existing relationship'             then 'existing_relationship'
end
where lead_source in (
  'street_pack_war_room',
  'street_pack_war_room_maps',
  'identified_dump_mine_pilot_01',
  'walkhome_canvass',
  'warm intro',
  'warm_intro_maritza',
  'street_pack_homegrown_group',
  'existing relationship'
);

-- 2. The picklist. Null stays allowed: the 1898 null rows are honestly
-- unknown, and a new lead can be captured before its origin is known.
alter table wpa.wpa_businesses
  drop constraint if exists wpa_businesses_lead_source_check;

alter table wpa.wpa_businesses
  add constraint wpa_businesses_lead_source_check
  check (
    lead_source is null
    or lead_source in (
      'saw_in_person',
      'referral',
      'maps_scan',
      'event',
      'inbound',
      'existing_relationship'
    )
  );

-- 3. One line of meaning per allowed value.
comment on column wpa.wpa_businesses.lead_source is
'How the business first reached White Pine. One line per allowed value.
saw_in_person - met face to face in the field, outside a formal event
referral - a person or a community group post pointed us at the business
maps_scan - found by scanning Google Maps for businesses in an area
event - met at a named event, fair, or meetup
inbound - the business contacted us first
existing_relationship - we already knew or had worked with them before the CRM
NULL means the origin is honestly unknown.';

commit;
