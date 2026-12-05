-- Migration: take the public key off privileged writes in wpa
-- Date: 2026-12-05
-- Report: Bob/Coding/2026-12-05-command-center-who-can-read-report.md (recommendation 1 and 2)
-- Undo: supabase/undo-20261205120100-anon-lockdown.sql
--
-- The dashboard ships its public anon key in the bundle. Today that key can run
-- four SECURITY DEFINER functions with no caller check, so an unauthenticated
-- caller can append activity, convert a business into a client, move a stage,
-- and end an engagement. It can also insert, update and delete every row in
-- wpa.banbury_pin_sets.
--
-- What stays open on purpose:
--   * wpa.banbury_pin_set_by_token — the ?pinToken= handout. SECURITY DEFINER,
--     reads one set by a 16+ character token. Deliberately anon-executable.
--   * select on wpa.banbury_pin_sets — the Banbury map lists and loads sets with
--     the public key. Writes are what close here.
--   * authenticated keeps its full access on every wpa table, unchanged.

begin;

revoke execute on function wpa.append_activity(text, text, text, timestamp with time zone, text) from public, anon;
revoke execute on function wpa.convert_to_client(text, text, numeric, text) from public, anon;
revoke execute on function wpa.end_engagement(text, text, text) from public, anon;
revoke execute on function wpa.move_to_stage(text, text, text) from public, anon;

drop policy if exists banbury_pin_sets_anon_all on wpa.banbury_pin_sets;
create policy banbury_pin_sets_anon_read on wpa.banbury_pin_sets
  for select to anon using (true);

revoke insert, update, delete, truncate, references, trigger on wpa.banbury_pin_sets from anon;
grant select on wpa.banbury_pin_sets to anon;

commit;
