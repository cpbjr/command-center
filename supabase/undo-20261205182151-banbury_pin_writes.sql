-- Undo for 20261205182151_banbury_pin_writes.sql
-- Restores the anon ALL policy and the anon write grants.

begin;

drop policy if exists banbury_pin_sets_anon_read on wpa.banbury_pin_sets;
create policy banbury_pin_sets_anon_all on wpa.banbury_pin_sets
  for all to anon using (true) with check (true);

grant select, insert, update, delete on wpa.banbury_pin_sets to anon;

commit;
