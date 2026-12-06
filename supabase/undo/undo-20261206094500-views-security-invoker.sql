-- Undo for 20261206094500_wpa_views_security_invoker.sql
-- Returns both views to the pre-migration default (SECURITY DEFINER shape,
-- reloptions null). RESET restores the null reloptions exactly, where
-- SET (security_invoker = false) would leave an explicit false entry.

ALTER VIEW wpa.wpa_businesses_with_score RESET (security_invoker);
ALTER VIEW wpa.winnow_performance RESET (security_invoker);
