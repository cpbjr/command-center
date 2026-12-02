-- Undo for 20261202120000_dashboard_schema.sql (Oscar, 2026-12-02).
-- Run only if the dashboard tables must come off the live project.
-- Verified shape: drops the four new tables, the stage-history trigger and
-- function, the two helper functions, and the added columns, and restores the
-- original wpa_activity_type_check. The backfilled history rows are lost.

begin;

drop trigger if exists trg_z_stage_history on wpa.wpa_businesses;
drop function if exists wpa.log_stage_change();

drop table if exists wpa.dashboard_widgets;
drop table if exists wpa.dashboard_targets;
drop table if exists wpa.dashboard_widget_catalog;
drop table if exists wpa.wpa_stage_history;

drop function if exists wpa.is_owner();
drop function if exists books.can_read();

alter table wpa.wpa_businesses
  drop column if exists est_monthly_value,
  drop column if exists stage_changed_at;

alter table wpa.wpa_activity
  drop column if exists scheduled_for;

alter table wpa.wpa_activity
  drop constraint if exists wpa_activity_type_check;
alter table wpa.wpa_activity
  add constraint wpa_activity_type_check
  check (type = any (array['call','email','meeting','text','action','note','stage_change']));

commit;
