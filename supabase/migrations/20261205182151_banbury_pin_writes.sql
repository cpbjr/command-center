-- Migration: close the public key's writes on wpa.banbury_pin_sets
-- Date: 2026-12-05
-- Report: Bob/Coding/2026-12-05-command-center-who-can-read-report.md, recommendation 2
-- Undo: supabase/undo-20261205182100-banbury_pin_writes.sql
--
-- The anon key ships in the dashboard bundle and held SELECT, INSERT, UPDATE and
-- DELETE on this table through an ALL policy with `true` on both sides.
--
-- The live map is TurfSheet at /turfsheet/maps, which writes
-- turfsheet.banbury_pin_sets in the old project. The standalone Banbury map that
-- read and wrote this table is no longer served: /banbury-map/ redirects to
-- /turfsheet/maps. So no live page needs the writes here.
--
-- SELECT stays for anon on purpose: a handout or a future map page reads sets by
-- the public key, and wpa.banbury_pin_set_by_token still serves the ?pinToken=
-- path. authenticated keeps full access, unchanged.

begin;

drop policy if exists banbury_pin_sets_anon_all on wpa.banbury_pin_sets;
create policy banbury_pin_sets_anon_read on wpa.banbury_pin_sets
  for select to anon using (true);

revoke insert, update, delete, truncate, references, trigger on wpa.banbury_pin_sets from anon;
grant select on wpa.banbury_pin_sets to anon;

commit;
