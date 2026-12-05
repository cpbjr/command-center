-- Undo for 20261205120100_anon_lockdown.sql
-- Restores the anon grants and the ALL policy that the lockdown removed.

begin;

grant execute on function wpa.append_activity(text, text, text, timestamp with time zone, text) to public, anon;
grant execute on function wpa.convert_to_client(text, text, numeric, text) to public, anon;
grant execute on function wpa.end_engagement(text, text, text) to public, anon;
grant execute on function wpa.move_to_stage(text, text, text) to public, anon;

drop policy if exists banbury_pin_sets_anon_read on wpa.banbury_pin_sets;
create policy banbury_pin_sets_anon_all on wpa.banbury_pin_sets
  for all to anon using (true) with check (true);

grant select, insert, update, delete on wpa.banbury_pin_sets to anon;

commit;
