-- Migration: human summaries on tasks and companies, outcome on activity
-- Date: 2026-12-05
-- Plan: .agent/Tasks/Implementation/2026-12-05-cc-phase2-plan.md
-- Undo: supabase/undo-20261205120000-summary-and-outcome.sql
--
-- Additive only. No backfill, no policy change, no data rewrite.
-- The close-out cron writes these; the cards read them. Activity already had
-- a summary column, so only "outcome" is new there (meeting show rate).

alter table wpa.wpa_tasks
  add column if not exists summary text;

alter table wpa.wpa_businesses
  add column if not exists summary text;

alter table wpa.wpa_activity
  add column if not exists outcome text;

comment on column wpa.wpa_tasks.summary is
  'Human summary, 3 lines or fewer, written by the nightly close-out. Cards show only this; notes and events sit behind a toggle.';
comment on column wpa.wpa_businesses.summary is
  'Human summary, 3 lines or fewer, written by the nightly summary run. Cards show only this; notes and activity sit behind a toggle.';
comment on column wpa.wpa_activity.outcome is
  'How a meeting or appointment ended: showed, no_show, rescheduled. Null until recorded.';
