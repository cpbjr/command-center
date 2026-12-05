-- Undo for 20261205180959_anon_function_grants.sql
-- Restores PUBLIC and anon EXECUTE on the four functions.

begin;

grant execute on function wpa.append_activity(text, text, text, timestamp with time zone, text) to public, anon;
grant execute on function wpa.convert_to_client(text, text, numeric, text) to public, anon;
grant execute on function wpa.end_engagement(text, text, text) to public, anon;
grant execute on function wpa.move_to_stage(text, text, text) to public, anon;

commit;
