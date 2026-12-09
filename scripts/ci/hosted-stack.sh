#!/usr/bin/env bash
# A throwaway Supabase stack on a GitHub-hosted runner, for the schema checks
# of e2e.yml (`migrations-replay`, `DB types drift`, `E2E (Desktop Chrome)`,
# `bruno`; since 2026-12-09, OpenProject #3424). They used to run on the self-hosted `e2e-light` runner on
# uwh against the shared dev database; here the database lives and dies inside
# the job, so other PRs' migrations and test data never reach it.
#
#   hosted-stack.sh start     write a CI-only config.toml copy, start the stack
#   hosted-stack.sh migrate   apply supabase/migrations to the stack's `postgres`
#
#   hosted-stack.sh env       export the stack's URL and keys to $GITHUB_ENV
#   hosted-stack.sh seed      the E2E role logins, random password + CRON_SECRET
#
# Env: STACK_ID (= container names, default StrummyCiSchema), STACK_DIR
# (default $RUNNER_TEMP/<STACK_ID>), STACK_EXCLUDE (containers not started).
# The stack's database is then the container `supabase_db_$STACK_ID` on
# 127.0.0.1:55322 (user/password `postgres`, the CLI's public defaults), so the
# docker-exec scripts in scripts/e2e-remote/ run unchanged with
# E2E_DEV_DB_CONTAINER / TYPES_DB_CONTAINER set to it.
#
# Same recipe as rls-hosted.yml and flows-hosted.yml (config patch, image pins,
# migration apply); those two still carry their own copy. 543xx is
# production's port range on uwh and must never appear here.
#
# CI only: a stray `supabase start` on uwh next to the real stacks is not
# something to find out about later.
set -euo pipefail

STACK_ID="${STACK_ID:-StrummyCiSchema}"
STACK_DIR="${STACK_DIR:-${RUNNER_TEMP:-/tmp}/$STACK_ID}"
# Schema checks need Postgres and GoTrue (it migrates the `auth` schema our
# migrations reference); nothing else.
STACK_EXCLUDE="${STACK_EXCLUDE:-realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB_CONTAINER="supabase_db_$STACK_ID"

[ "${CI:-}" = "true" ] || { echo "hosted-stack.sh runs in CI only (CI=true)." >&2; exit 2; }

write_config() {
  local dir="$STACK_DIR/supabase"
  mkdir -p "$dir/.temp"
  # Changes against supabase/config.toml: project id; every 543xx port → 553xx;
  # no seed and no CLI migrations (`migrate` applies them the way migrate-db.sh
  # does); no Studio, analytics or Google sign-in (it needs a client id).
  awk -v id="$STACK_ID" '
    /^\[/ { section = $0 }
    /^project_id = / { print "project_id = \"" id "\""; next }
    /^(port|shadow_port) = 543[0-9][0-9]$/ { sub(/= 543/, "= 553"); print; next }
    section == "[db.migrations]" && /^\[/ { print; print "enabled = false"; next }
    section == "[inbucket]" && /^\[/ { print; print "smtp_port = 55325"; next }
    /^enabled = true$/ && section ~ /^\[(db\.seed|studio|analytics|auth\.external\.google)\]$/ {
      print "enabled = false"; next
    }
    { print }
  ' "$REPO_ROOT/supabase/config.toml" > "$dir/config.toml"
  grep -qE "^project_id = \"$STACK_ID\"$" "$dir/config.toml" &&
    grep -qE '^port = 55322$' "$dir/config.toml" ||
    { echo "CI config.toml lacks the project id or port 55322" >&2; exit 1; }
  if grep -nE '^[a-z_]*port = 543' "$dir/config.toml"; then
    echo "a production-shaped 543xx port survived the patch" >&2; exit 1
  fi
  # Production's images, as StrummyTest and rls-hosted.yml.
  printf '17.6.1.132' > "$dir/.temp/postgres-version"
  printf 'v2.189.0' > "$dir/.temp/gotrue-version"
  printf 'v14.12' > "$dir/.temp/rest-version"
}

start_stack() {
  write_config
  # The key table `supabase start` prints is redacted before it reaches the log.
  supabase start --workdir "$STACK_DIR" -x "$STACK_EXCLUDE" 2>&1 |
    sed -E 's/eyJ[A-Za-z0-9._-]{20,}/<redacted-jwt>/g; s/sb_(publishable|secret)_[A-Za-z0-9_-]+/sb_\1_<redacted>/g; s/[A-Za-z0-9_-]{32,}/<redacted>/g'
  docker exec "$DB_CONTAINER" pg_isready -U postgres -q ||
    { echo "$DB_CONTAINER is not accepting connections" >&2; exit 1; }
  echo "Stack $STACK_ID up: $DB_CONTAINER on 127.0.0.1:55322."
}

# Every file in name order, the baseline included, as migrate-db.sh `apply`
# does it: psql as `postgres`, one transaction per file unless the file has its
# own BEGIN/COMMIT, stop at the first error, 5 s lock / 120 s statement timeouts.
apply_migrations() {
  local log="${MIGRATIONS_LOG:-$STACK_DIR/migrations.log}" file
  local -a files wrap
  mapfile -t files < <(find "$REPO_ROOT/supabase/migrations" -maxdepth 1 -name '*.sql' | sort)
  [ "${#files[@]}" -gt 0 ] || { echo "no migrations found" >&2; exit 2; }
  : > "$log"
  for file in "${files[@]}"; do
    wrap=(--single-transaction)
    grep -qiE '^[[:space:]]*(begin|commit)[[:space:]]*;' "$file" && wrap=()
    echo "--- $(basename "$file")" >> "$log"
    if ! docker exec -i -e PGOPTIONS='-c lock_timeout=5s -c statement_timeout=120s' "$DB_CONTAINER" \
      psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "${wrap[@]}" < "$file" >> "$log" 2>&1; then
      echo "::error file=supabase/migrations/$(basename "$file")::did not apply to a fresh database"
      tail -30 "$log" >&2
      exit 1
    fi
  done
  echo "Applied ${#files[@]} migrations to a fresh database (log: $log)."
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -qc "notify pgrst, 'reload schema'"
}

# Every Supabase name the app and the tests read, pointed at this stack (as
# scripts/test-stack/e2e-env.sh does for StrummyTest), into $GITHUB_ENV. The
# keys are the throwaway stack's own, masked before anything can print them.
export_env() {
  local status url anon service
  status="$(supabase status --workdir "$STACK_DIR" -o env 2>/dev/null)"
  val() { sed -nE "s/^$1=\"?([^\"]*)\"?$/\1/p" <<<"$status" | head -1; }
  url="$(val API_URL)" anon="$(val ANON_KEY)" service="$(val SERVICE_ROLE_KEY)"
  [ -n "$anon" ] && [ -n "$service" ] || { echo "supabase status gave no keys" >&2; exit 1; }
  echo "::add-mask::$anon"
  echo "::add-mask::$service"
  [ "$url" = "http://127.0.0.1:55321" ] || { echo "stack API is $url, expected :55321" >&2; exit 1; }
  {
    for n in NEXT_PUBLIC_SUPABASE_LOCAL_URL NEXT_PUBLIC_SUPABASE_URL SUPABASE_URL; do echo "$n=$url"; done
    for n in NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY NEXT_PUBLIC_SUPABASE_ANON_KEY SUPABASE_ANON_KEY; do echo "$n=$anon"; done
    for n in SUPABASE_LOCAL_SERVICE_ROLE_KEY SUPABASE_SERVICE_ROLE_KEY; do echo "$n=$service"; done
  } >> "${GITHUB_ENV:?}"
}

# The dev stack's seed (supabase/seed.sql: the song library — what `npm run
# seed` loads on a local stack; some specs read songs they did not create),
# then the four role logins + teacher@ teaches student@
# (scripts/test-stack/e2e-accounts.sql) with a password random per run, and a
# random CRON_SECRET. Everything else each spec seeds itself.
seed_accounts() {
  local pw cron role
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q \
    < "$REPO_ROOT/supabase/seed.sql"
  pw="$(openssl rand -hex 16)" && echo "::add-mask::$pw"
  cron="$(openssl rand -hex 24)" && echo "::add-mask::$cron"
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -q -v test_password="$pw" \
    < "$REPO_ROOT/scripts/test-stack/e2e-accounts.sql"
  {
    for role in ADMIN TEACHER STUDENT PARENT; do
      echo "TEST_${role}_PASSWORD=$pw"
      echo "${role}_PASSWORD=$pw" # scripts/ci/run-bruno.sh
      echo "${role}_EMAIL=$(tr '[:upper:]' '[:lower:]' <<<"$role")@dev.local"
    done
    echo "CRON_SECRET=$cron"
  } >> "${GITHUB_ENV:?}"
}

case "${1:-}" in
  start) start_stack ;;
  migrate) apply_migrations ;;
  env) export_env ;;
  seed) seed_accounts ;;
  *) echo "usage: hosted-stack.sh start|migrate|env|seed" >&2; exit 2 ;;
esac
