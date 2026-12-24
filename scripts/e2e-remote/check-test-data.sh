#!/usr/bin/env bash
# Read-only test-data hygiene report: counts QA/test-account activity that has
# drifted into StudentProduction (real students' data lives in the same tables,
# so nothing here is ever deleted automatically).
#
# COUNTS ONLY. The repository is public, and so are its job logs and summaries:
# never select a row, a name, an address or an id from production here. To see
# the rows behind a number, run its query by hand on the EliteDesk.
#
# Runs on the EliteDesk, where both stacks are local Docker containers.
# NEVER writes to either database.
#
# A finding never fails the build: this is a report, not a gate. A query the
# database did not answer does (exit 2) — an empty reply used to be printed as
# "no critical findings".
#
#   check-test-data.sh [report-output-path]
set -euo pipefail

# shellcheck source=scripts/e2e-remote/schema-dump.lib.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/schema-dump.lib.sh"

DEV="${E2E_DEV_DB_CONTAINER:-supabase_db_StrummyDevelopment}"
PROD="${E2E_PROD_DB_CONTAINER:-supabase_db_StudentProduction}"
OUT="${1:-/tmp/strummy-test-data-report.txt}"

# Emptied first: a run that fails must not leave an earlier report behind.
: > "$OUT"

require_container "$DEV"
require_container "$PROD"

# The one number a `select count(*)` returns. Args: <container> <query>.
# Each query runs inside its own container: Docker on uwh does not route the dev
# network to prod's published port (2026-10-19). psql's message stays on stderr.
count() {
  local container="$1" sql="$2" n
  n=$(docker exec "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -At -c "$sql") ||
    { echo "query failed in $container: $sql" >&2; return 2; }
  [[ "$n" =~ ^[0-9]+$ ]] ||
    { echo "expected one number from $container: $sql" >&2; return 2; }
  echo "$n"
}

# Every number is read before anything is printed: `set -e` ends the script on
# the first one that is missing, so a report is either complete or absent.

# Reported as critical, although the public demo cohort (lib/demo/) carries this flag too.
DEV_FLAGGED=$(count "$PROD" "select count(*) from profiles where is_development")
# May be documented accounts or undocumented QA drift — a human decides.
PLUS_ALIASES=$(count "$PROD" "select count(*) from profiles
  where split_part(email, '@', 1) like '%+%'")
# A repeated-submission bug looks the same as test clutter.
DOUBLE_LESSONS=$(count "$PROD" "select count(*) from (select 1 from lessons
  group by teacher_id, student_id, scheduled_at having count(*) > 1) d")
DOUBLE_SOTW=$(count "$PROD" "select count(*) from (select 1 from song_of_the_week
  group by song_id, active_from, active_until having count(*) > 1) d")
# Context only: dev is expected to be full of synthetic data.
DEV_PROFILES=$(count "$DEV" "select count(*) from profiles")
DEV_PROFILES_FLAGGED=$(count "$DEV" "select count(*) from profiles where is_development")

{
  echo "Test-data hygiene report — $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "=================================================="
  echo
  echo "- [prod] profiles with is_development: $DEV_FLAGGED"
  echo "- [prod] profiles with a '+' alias in the address: $PLUS_ALIASES"
  echo "- [prod] lessons booked twice (same teacher, student and time): $DOUBLE_LESSONS"
  echo "- [prod] songs of the week set twice (same song and window): $DOUBLE_SOTW"
  echo "- [dev] profiles: $DEV_PROFILES"
  echo "- [dev] profiles with is_development: $DEV_PROFILES_FLAGGED"
  echo
  if [ "$DEV_FLAGGED" != 0 ]; then
    echo "Result: CRITICAL — dev-flagged profiles in StudentProduction; investigate before the next release."
  else
    echo "Result: no critical findings. The other [prod] counts may be drift worth cleaning up."
  fi
} | tee "$OUT"
