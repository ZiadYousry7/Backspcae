#!/usr/bin/env bash
# Runs migrations + RLS/posting tests against a throwaway PostgreSQL.
#   - With DATABASE_URL set (CI service container): uses that server.
#   - Otherwise: starts a temporary local cluster (needs PostgreSQL 15+ binaries).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MIGRATIONS="$HERE/../migrations"

if [ -n "${DATABASE_URL:-}" ]; then
  ADMIN_URL="$DATABASE_URL"
  DB_URL="$(echo "$DATABASE_URL" | sed -E 's#/[^/?]+(\?|$)#/bizpilot_test\1#')"
else
  PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
  DATA="$(mktemp -d)"
  PORT="${PGPORT_TEST:-54329}"
  RUN_AS=()
  if [ "$(id -u)" = "0" ]; then chown postgres "$DATA"; RUN_AS=(runuser -u postgres --); fi
  "${RUN_AS[@]}" "$PGBIN/initdb" -D "$DATA" -A trust -U postgres >/dev/null
  "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=''" -l "$DATA/server.log" -w start >/dev/null
  trap '"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT
  ADMIN_URL="postgresql://postgres@/postgres?host=/tmp&port=$PORT"
  DB_URL="postgresql://postgres@/bizpilot_test?host=/tmp&port=$PORT"
fi
psql "$ADMIN_URL" -q -v ON_ERROR_STOP=1 -c "drop database if exists bizpilot_test" -c "create database bizpilot_test"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$HERE/supabase_shim.sql"
for f in "$MIGRATIONS"/*.sql; do
  echo "migrate: $(basename "$f")"
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$f"
done
for t in rls_and_posting_test.sql sync_test.sql; do
  psql "$DB_URL" -q -o /dev/null -v ON_ERROR_STOP=1 -f "$HERE/$t"
done
"$HERE/../build_setup.sh" --check
echo "ALL DATABASE TESTS PASSED"
