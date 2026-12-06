#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

cname="command-center-dash-${RANDOM}-${RANDOM}"
password="command-center-dash-test-password"
migration="supabase/migrations/20261202120000_dashboard_schema.sql"
crm_migration="supabase/migrations/20261202160000_d2_crm_widgets.sql"
outreach_migration="supabase/migrations/20261202180000_d3a_outreach_widgets.sql"
pipeline_migration="supabase/migrations/20261202200000_d3b_pipeline_widgets.sql"
money_migration="supabase/migrations/20261202220000_d4a_money_widgets.sql"
money2_migration="supabase/migrations/20261202300000_d4b_money_widgets_2.sql"
today_migration="supabase/migrations/20261202400000_d5_today_widgets.sql"
mcp_views_migration="supabase/migrations/20261202500000_d6a_mcp_views.sql"
followup_migration="supabase/migrations/20261203041240_d7_meeting_counts_and_calls.sql"
lead_source_migration="supabase/migrations/20261203041419_d8_lead_source_picklist.sql"
secinv_migration="supabase/migrations/20261206094500_wpa_views_security_invoker.sql"

cleanup() {
  docker rm -f "$cname" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "starting ${cname}"

docker run -d --rm \
  --name "$cname" \
  --env "POSTGRES_PASSWORD=${password}" \
  postgres:16

ready=0
for _ in $(seq 1 60); do
  if docker exec "$cname" pg_isready -U postgres -d postgres >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done

if [ "$ready" -ne 1 ]; then
  echo "failed: postgres did not become ready" >&2
  exit 1
fi

apply() {
  local file="$1"
  echo "applying ${file}"
  if ! docker exec -i "$cname" psql -v ON_ERROR_STOP=1 -U postgres -d postgres -X < "$file"; then
    echo "failed: ${file}" >&2
    exit 1
  fi
  echo "applied ${file}"
}

# Runs an assertion file that must fail, so a check cannot pass by accident
# before the object it covers exists.
expect_fail() {
  local label="$1"
  local file="$2"
  local status=0
  set +e
  docker exec -i "$cname" psql -v ON_ERROR_STOP=1 -U postgres -d postgres -X < "$file"
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    echo "failed: ${label} passed before the migration" >&2
    exit 1
  fi
  echo "red: ${label} failed before the migration (exit ${status})"
}

apply "supabase/test/dashboard/00_auth_stub.sql"
apply "supabase/test/dashboard/01_live_shape.sql"

expect_fail "schema assertions" "supabase/test/dashboard/02_assert.sql"
expect_fail "CRM widget assertions" "supabase/test/dashboard/03_assert_crm_widgets.sql"
expect_fail "outreach widget assertions" "supabase/test/dashboard/04_assert_outreach.sql"
expect_fail "pipeline widget assertions" "supabase/test/dashboard/05_assert_pipeline.sql"
expect_fail "money widget assertions" "supabase/test/dashboard/06_assert_money.sql"
expect_fail "money widget II assertions" "supabase/test/dashboard/07_assert_money_2.sql"
expect_fail "today widget assertions" "supabase/test/dashboard/08_assert_today.sql"
expect_fail "D6a MCP view assertions" "supabase/test/dashboard/09_assert_d6a.sql"
expect_fail "D8 lead source assertions" "supabase/test/dashboard/10_assert_d8.sql"
expect_fail "security invoker assertions" "supabase/test/dashboard/11_assert_security_invoker.sql"

apply "$migration"
apply "$crm_migration"
apply "$outreach_migration"
apply "$pipeline_migration"
apply "$money_migration"
apply "$money2_migration"
apply "$today_migration"
apply "$mcp_views_migration"
apply "$followup_migration"
apply "$lead_source_migration"
apply "$secinv_migration"

echo "green: assertions after the migrations"
apply "supabase/test/dashboard/02_assert.sql"
apply "supabase/test/dashboard/03_assert_crm_widgets.sql"
apply "supabase/test/dashboard/04_assert_outreach.sql"
apply "supabase/test/dashboard/05_assert_pipeline.sql"
apply "supabase/test/dashboard/06_assert_money.sql"
apply "supabase/test/dashboard/07_assert_money_2.sql"
apply "supabase/test/dashboard/08_assert_today.sql"
apply "supabase/test/dashboard/09_assert_d6a.sql"
apply "supabase/test/dashboard/10_assert_d8.sql"
apply "supabase/test/dashboard/11_assert_security_invoker.sql"
echo "green: assertions passed after the migrations"

echo "re-applying the migrations to prove they are idempotent"
apply "$migration"
apply "$crm_migration"
apply "$outreach_migration"
apply "$pipeline_migration"
apply "$money_migration"
apply "$money2_migration"
apply "$today_migration"
apply "$mcp_views_migration"
apply "$followup_migration"
apply "$lead_source_migration"
apply "$secinv_migration"
apply "supabase/test/dashboard/02_assert.sql"
apply "supabase/test/dashboard/03_assert_crm_widgets.sql"
apply "supabase/test/dashboard/04_assert_outreach.sql"
apply "supabase/test/dashboard/05_assert_pipeline.sql"
apply "supabase/test/dashboard/06_assert_money.sql"
apply "supabase/test/dashboard/07_assert_money_2.sql"
apply "supabase/test/dashboard/08_assert_today.sql"
apply "supabase/test/dashboard/09_assert_d6a.sql"
apply "supabase/test/dashboard/11_assert_security_invoker.sql"
echo "green: assertions passed after a second apply"

echo "test-dashboard-db: ok"
