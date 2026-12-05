-- Migration: remove the pin-save helper that was applied outside the ledger
-- Date: 2026-12-05
-- Undo: supabase/undo-20261205182000-drop_untracked_pin_save.sql
--
-- wpa.app_secrets and wpa.banbury_pin_set_save were applied straight to the
-- database (no schema_migrations row) while building an ops-keyed save path for
-- the standalone Banbury map. The live map turned out to be TurfSheet at
-- /turfsheet/maps, which writes turfsheet.banbury_pin_sets in the old project,
-- so nothing reads or calls either object. Remove them and keep the surface
-- honest.

begin;

drop function if exists wpa.banbury_pin_set_save(uuid, jsonb, text);
drop table if exists wpa.app_secrets;

commit;
