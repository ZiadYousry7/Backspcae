#!/usr/bin/env bash
# Runs every pgTAP test file against the local Supabase database.
# Each file runs in its own transaction (helpers + test) and is rolled back.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
psql "$DB_URL" -qc "create extension if not exists pgtap with schema extensions" >/dev/null
fail=0
for f in "$DIR"/[0-9]*.sql; do
  out=$( { echo "begin;"; echo "set search_path = public, extensions;"; cat "$DIR/helpers/setup.sql" "$f"; echo "rollback;"; } \
         | psql "$DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 2>&1 ) || { echo "ERROR in $(basename "$f")"; echo "$out"; fail=1; continue; }
  total=$(grep -cE '^(not )?ok ' <<<"$out" || true)
  bad=$(grep -E '^not ok ' <<<"$out" || true)
  if [[ -n "$bad" ]]; then
    echo "FAIL $(basename "$f") ($total tests)"; echo "$out" | grep -E -A4 '^not ok ' ; fail=1
  else
    echo "PASS $(basename "$f") — $total tests"
  fi
  grep -E '^# Looks like' <<<"$out" && fail=1 || true
done
exit $fail
