-- Asserts for 20261206094500_wpa_views_security_invoker.sql.
-- Red before the migration (views carry no security_invoker reloption),
-- green after. Also proves the view column lists are unchanged, since the
-- migration must not touch them.

do $$
declare
  v_businesses_cols text;
  v_winnow_cols text;
begin
  -- security_invoker must be set on both views.
  if not exists (
    select 1 from pg_catalog.pg_class
    where oid = 'wpa.wpa_businesses_with_score'::regclass
      and reloptions @> '{security_invoker=true}'
  ) then
    raise exception 'wpa.wpa_businesses_with_score is not security_invoker';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_class
    where oid = 'wpa.winnow_performance'::regclass
      and reloptions @> '{security_invoker=true}'
  ) then
    raise exception 'wpa.winnow_performance is not security_invoker';
  end if;

  -- Column lists must be identical to the pre-migration view.
  select string_agg(column_name, ',' order by ordinal_position)
    into v_businesses_cols
  from information_schema.columns
  where table_schema = 'wpa' and table_name = 'wpa_businesses_with_score';

  if v_businesses_cols <> 'id,name,address,phone,website_url,gbp_categories,search_query,discovered_at,discovery_rank,rank_total_candidates,google_maps_uri,business_status,rating,user_rating_count,raw_data,created_at,updated_at,notes,folder_path,gbp_primary_type,lead_source,closed_date,contract_value,lifecycle_stage,dropped_reason,latest_score' then
    raise exception 'wpa_businesses_with_score column list changed: %', v_businesses_cols;
  end if;

  select string_agg(column_name, ',' order by ordinal_position)
    into v_winnow_cols
  from information_schema.columns
  where table_schema = 'wpa' and table_name = 'winnow_performance';

  if v_winnow_cols <> 'score_band,decision,haiku_decision,total_decisions,with_outcome,converted,human_overrides,conversion_rate_pct' then
    raise exception 'winnow_performance column list changed: %', v_winnow_cols;
  end if;
end
$$;

-- Grants: authenticated keeps SELECT, and anon must not gain it.
do $$
begin
  if not has_table_privilege('authenticated', 'wpa.wpa_businesses_with_score', 'select') then
    raise exception 'authenticated lost SELECT on wpa_businesses_with_score';
  end if;
  if not has_table_privilege('authenticated', 'wpa.winnow_performance', 'select') then
    raise exception 'authenticated lost SELECT on winnow_performance';
  end if;
  if has_table_privilege('anon', 'wpa.wpa_businesses_with_score', 'select') then
    raise exception 'anon holds SELECT on wpa_businesses_with_score';
  end if;
  if has_table_privilege('anon', 'wpa.winnow_performance', 'select') then
    raise exception 'anon holds SELECT on winnow_performance';
  end if;
end
$$;
