-- Migration: take the public key off the four privileged functions in wpa
-- Date: 2026-12-05
-- Report: Bob/Coding/2026-12-05-command-center-who-can-read-report.md, recommendation 1
-- Undo: supabase/undo-20261205120100-anon_function_grants.sql
--
-- The dashboard ships its public anon key in the bundle. That key can run four
-- SECURITY DEFINER functions with no caller check: append activity, convert a
-- business into a client, move a stage, end an engagement.
--
-- The grant that opens them is to PUBLIC, not to anon, so both are revoked.
-- authenticated and service_role keep theirs: the dashboard and the MCP call
-- these as a signed-in user and as the service role. No anon path calls any of
-- them.
--
-- wpa.banbury_pin_set_by_token stays anon-executable on purpose. It is the
-- ?pinToken= handout and reads one set by a 16+ character token.

begin;

revoke execute on function wpa.append_activity(text, text, text, timestamp with time zone, text) from public, anon;
revoke execute on function wpa.convert_to_client(text, text, numeric, text) from public, anon;
revoke execute on function wpa.end_engagement(text, text, text) from public, anon;
revoke execute on function wpa.move_to_stage(text, text, text) from public, anon;

commit;
