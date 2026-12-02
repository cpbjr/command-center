#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

cname="command-center-dash-${RANDOM}-${RANDOM}"
password="command-center-dash-test-password"
migration="supabase/migrations/20261202120000_dashboard_schema.sql"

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

apply "supabase/test/dashboard/00_auth_stub.sql"
apply "supabase/test/dashboard/01_live_shape.sql"

echo "red: assertions before the migration (expect a missing column or table)"
set +e
docker exec -i "$cname" psql -v ON_ERROR_STOP=1 -U postgres -d postgres -X \
  < "supabase/test/dashboard/02_assert.sql"
red_status=$?
set -e

if [ "$red_status" -eq 0 ]; then
  echo "failed: assertions passed before the migration" >&2
  exit 1
fi
echo "red: assertions failed before the migration (exit ${red_status})"

apply "$migration"

echo "green: assertions after the migration"
apply "supabase/test/dashboard/02_assert.sql"
echo "green: assertions passed after the migration"

echo "re-applying the migration to prove it is idempotent"
apply "$migration"
apply "supabase/test/dashboard/02_assert.sql"
echo "green: assertions passed after a second apply"

echo "test-dashboard-db: ok"
