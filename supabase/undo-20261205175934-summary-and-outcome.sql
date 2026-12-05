-- Undo for 20261205175934_summary_and_outcome.sql
-- Drops the three columns added in that migration. Destroys any summaries written.

alter table if exists wpa.wpa_activity drop column if exists outcome;
alter table if exists wpa.wpa_businesses drop column if exists summary;
alter table if exists wpa.wpa_tasks drop column if exists summary;
