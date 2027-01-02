#!/usr/bin/env bash
# Apply pending supabase/migrations to a Supabase stack on the EliteDesk (uwh).
# Run by .github/workflows/deploy-db.yml after every push to a branch, against
# that branch's database: dev → dev, test → test, main → prod. It replaced a
# human remembering `psql < file` (forgotten for #901: lesson_transcripts
# existed in dev and in main's code, never in prod).
#
#   migrate-db.sh <dev|test|prod> plan   list pending files, flag destructive ones (only ever
#                                       creates the bookkeeping table)
#   migrate-db.sh <dev|test|prod> apply  backup (dev, prod) → apply pending in order → record each
#   migrate-db.sh <dev|test|prod> accept <version>...
#                                       re-record one applied file after a human verified its
#                                       edit is harmless; never runs it
#   migrate-db.sh <dev|test|prod> baseline <version>
#                                       record every file ≤ version as applied WITHOUT running
#                                       it (one-off, for a database migrated by hand)
#
# Bookkeeping lives in strummy_ops.applied_migrations — outside `public`, so the
# parity/replay/types checks never see it. supabase_migrations.schema_migrations
# is not used: it is missing on dev and stale on prod (last row 2026-08-12).
#
# Env: MIGRATE_ALLOW_DESTRUCTIVE=true to apply files the plan flags as destructive
# (set by the workflow only after a human approved the `production-db` environment).
#      MIGRATE_MAX_PENDING (default 10) — refuse a larger batch: that means the
# bookkeeping is wrong, not that ten migrations are really waiting.
#      MIGRATE_PUSH_BASE (the commit the branch stood on before this push) — files
# the push itself brought do not count towards that limit: a release carries
# weeks of them at once.
set -euo pipefail

# `classify <file>...` needs no database: it prints why each file would need
# approval (or "additive") — the same rules `apply` enforces.
if [ "${1:-}" = "classify" ]; then
  CLASSIFY_ONLY=1
  TARGET=dev
  MODE=classify
else
  TARGET="${1:?usage: migrate-db.sh <dev|test|prod> <plan|apply|baseline> [version] | classify <file>...}"
  MODE="${2:?usage: migrate-db.sh <dev|test|prod> <plan|apply|baseline> [version]}"
fi
case "$TARGET" in
  dev) CONTAINER="${E2E_DEV_DB_CONTAINER:-supabase_db_StrummyDevelopment}" ;;
  # StrummyTest: anonymised copy of production for the `test` branch (scripts/test-stack/)
  test) CONTAINER="${E2E_TEST_DB_CONTAINER:-supabase_db_StrummyTest}" ;;
  prod) CONTAINER="${E2E_PROD_DB_CONTAINER:-supabase_db_StudentProduction}" ;;
  *) echo "target must be dev, test or prod" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIGRATIONS_DIR="$ROOT/supabase/migrations"
MAX_PENDING="${MIGRATE_MAX_PENDING:-10}"
# A non-number would make the `-gt` test below error out and read as "not too
# many" — the guard would be off. Stop instead (the value can come from a person).
[[ "$MAX_PENDING" =~ ^[0-9]+$ ]] || {
  echo "MIGRATE_MAX_PENDING must be a whole number, got '$MAX_PENDING'." >&2
  exit 1
}
BACKUP_DIR="${MIGRATE_BACKUP_DIR:-$HOME/backups}"

# Statements that lose or rewrite data, or break running code — always need
# approval: drops, renames, type changes, truncate, delete, `update … set`
# (rewrites existing rows) and any `drop … cascade` (takes dependants with it).
# Adding never does. `drop function|view|trigger|policy|index|constraint|sequence`
# is allowed only when the same file recreates that name (see
# dropped_without_recreate): the idempotency idiom, not a removal.
DESTRUCTIVE_RE='(^|[^a-z_])(drop[[:space:]]+(table|column|type|schema|materialized[[:space:]]+view)|rename[[:space:]]+(to|column)|alter[[:space:]]+column[[:space:]]+[a-z_"]+[[:space:]]+(set[[:space:]]+data[[:space:]]+)?type|truncate[[:space:]]|delete[[:space:]]+from|update[[:space:]]+(only[[:space:]]+)?[a-z0-9_.]+([[:space:]]+(as[[:space:]]+)?[a-z0-9_]+)?[[:space:]]+set[[:space:]]|drop[[:space:]][^;]*[[:space:]]cascade)'

psql_q() { docker exec -i "$CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
psql_c() { docker exec "$CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }

ensure_bookkeeping() {
  psql_q <<'SQL'
set client_min_messages = warning;
create schema if not exists strummy_ops;
create table if not exists strummy_ops.applied_migrations (
  version    text primary key,
  name       text not null,
  checksum   text not null,
  applied_at timestamptz not null default now(),
  applied_by text not null
);
SQL
}

version_of() { basename "$1" | cut -d_ -f1; }
# v2: hash of the SQL only — comments, trailing spaces and blank lines do not
# count, so a comment touch-up (#925 renamed a stack in one) is not an "edit".
# Legacy rows hold the raw-file sha256 and are upgraded the first time they
# still match (see collect_pending).
raw_checksum_of() { sha256sum "$1" | cut -d' ' -f1; }
checksum_of() {
  echo "v2:$(sed -e 's/--.*$//' -e 's/[[:space:]]*$//' "$1" | grep -v '^$' | sha256sum | cut -d' ' -f1)"
}
# Lowercase, no comments, no quotes — and no function/procedure BODIES: an
# `update`/`delete` inside `create function … as $$ … $$` is stored code, not
# run by the migration. `do $$ … $$` blocks DO run, so they stay in.
# A foreign key's `on delete|update cascade` is renamed so the `drop … cascade`
# rule cannot read it, and the file becomes ONE line: a statement split over
# lines (`update public.t` / `set …`, `delete` / `from …`) is still one
# statement (2026-12-03: `update public.profiles p set` slipped past, #1257).
normalized() {
  sed 's/--.*$//' "$1" | tr '[:upper:]' '[:lower:]' | tr -d '"' |
    perl -0pe 's/(create\s+(?:or\s+replace\s+)?(?:function|procedure)\b[^;]*?\bas\s+)\$(\w*)\$.*?\$\2\$/$1 \x27\x27/gs;
      s/\bon\s+(delete|update)\s+cascade\b/on $1 fk_cascade/gs' |
    tr '\n\t' '  '
}

# Objects a migration may drop only to recreate them (the idempotency idiom).
# A drop with no matching create/add of the same name in the same file removes
# something that may still be needed — that needs a human, like a dropped table.
SOFT_DROP_RE='drop[[:space:]]+(function|view|trigger|policy|index|constraint|sequence)[[:space:]]+(if[[:space:]]+exists[[:space:]]+)?[a-z0-9_.]+'

dropped_without_recreate() {
  local sql="$1" kind name
  while read -r kind name; do
    [ -z "$name" ] && continue
    name="${name##*.}" # public.foo → foo
    case "$kind" in
      constraint) grep -qE "add[[:space:]]+constraint[[:space:]]+([a-z0-9_]+\.)?$name([^a-z0-9_]|$)" <<<"$sql" && continue ;;
      index) grep -qE "create[[:space:]]+(unique[[:space:]]+)?index[[:space:]]+(concurrently[[:space:]]+)?(if[[:space:]]+not[[:space:]]+exists[[:space:]]+)?([a-z0-9_]+\.)?$name([^a-z0-9_]|$)" <<<"$sql" && continue ;;
      *) grep -qE "create[[:space:]]+(or[[:space:]]+replace[[:space:]]+)?$kind[[:space:]]+(if[[:space:]]+not[[:space:]]+exists[[:space:]]+)?([a-z0-9_]+\.)?$name([^a-z0-9_]|$)" <<<"$sql" && continue ;;
    esac
    echo "drop $kind $name"
  done < <(grep -oE "$SOFT_DROP_RE" <<<"$sql" | sed -E 's/^drop[[:space:]]+//; s/[[:space:]]+if[[:space:]]+exists//' | awk '{print $1, $2}')
}

is_destructive() {
  local sql
  sql="$(normalized "$1")"
  grep -qE "$DESTRUCTIVE_RE" <<<"$sql" && return 0
  [ -n "$(dropped_without_recreate "$sql")" ]
}

# Prints "version checksum" for every recorded migration.
recorded() { psql_c -c "select version || ' ' || checksum from strummy_ops.applied_migrations"; }

# Fills PENDING (files not yet recorded, in order) and fails on an edited file.
collect_pending() {
  local recorded_list file version sum known
  recorded_list="$(recorded)"
  PENDING=()
  # fd 3, not stdin: anything in the body that runs `docker exec -i` would
  # otherwise swallow the rest of the file list.
  while IFS= read -r file <&3; do
    version="$(version_of "$file")"
    sum="$(checksum_of "$file")"
    known="$(grep -E "^$version " <<<"$recorded_list" | cut -d' ' -f2 || true)"
    if [ -z "$known" ]; then
      PENDING+=("$file")
    elif [ "$known" = "$sum" ]; then
      continue
    elif [ "${known#v2:}" = "$known" ] && [ "$known" = "$(raw_checksum_of "$file")" ]; then
      record "$file" # legacy raw checksum, file unchanged → store the v2 form
    else
      echo "EDITED: $(basename "$file") changed after it was applied to $TARGET." >&2
      echo "Migrations are immutable once merged — put the change in a new file." >&2
      echo "If the change is known to be harmless, a human runs: migrate-db.sh $TARGET accept $version" >&2
      exit 1
    fi
  done 3< <(find "$MIGRATIONS_DIR" -maxdepth 1 -name '2*.sql' | sort)
}

# Names of the migration files added by the push being deployed, one per line.
# Nothing when no push started the run (schedule, by hand) or its base cannot be
# read: then every pending file counts.
arrived_with_push() {
  local base="${MIGRATE_PUSH_BASE:-}"
  [[ "$base" =~ ^[0-9a-f]{40}$ ]] || return 0
  # CI checks out the newest commit alone.
  git -C "$ROOT" cat-file -e "$base^{commit}" 2>/dev/null ||
    git -C "$ROOT" fetch -q --no-tags --depth=1 origin "$base" 2>/dev/null || return 0
  git -C "$ROOT" diff --no-renames --name-only --diff-filter=A "$base" HEAD -- supabase/migrations |
    sed 's|.*/||'
}

# Both plan and apply ask: a batch that apply refuses must not wait for an
# approval first (2027-01-01: 109 files were approved, then refused).
check_batch_size() {
  local arrived file unexpected=0
  [ "${#PENDING[@]}" -gt "$MAX_PENDING" ] || return 0
  arrived="$(arrived_with_push)"
  for file in "${PENDING[@]}"; do
    grep -qxF "$(basename "$file")" <<<"$arrived" || unexpected=$((unexpected + 1))
  done
  [ "$unexpected" -gt "$MAX_PENDING" ] || return 0
  echo "REFUSING: ${#PENDING[@]} pending files on $TARGET, $unexpected of them not from this push (max $MAX_PENDING)." >&2
  echo "Is the bookkeeping behind the real schema? Then run 'baseline' first." >&2
  echo "Are they really waiting? gh workflow run deploy-db.yml --ref <branch> -f max_pending=${#PENDING[@]}" >&2
  exit 1
}

record() {
  local file="$1"
  psql_c -c "insert into strummy_ops.applied_migrations (version, name, checksum, applied_by)
             values ('$(version_of "$file")', '$(basename "$file")', '$(checksum_of "$file")', '${GITHUB_SHA:-manual}')
             on conflict (version) do update set checksum = excluded.checksum, applied_at = now()"
}

plan() {
  local file destructive=false
  for file in "${PENDING[@]}"; do
    if is_destructive "$file"; then
      echo "PENDING (DESTRUCTIVE) $(basename "$file")"
      destructive=true
    else
      echo "PENDING $(basename "$file")"
    fi
  done
  [ "${#PENDING[@]}" -eq 0 ] && echo "Nothing pending on $TARGET."
  check_batch_size
  [ -n "${GITHUB_OUTPUT:-}" ] && {
    echo "pending=${#PENDING[@]}"
    echo "destructive=$destructive"
  } >> "$GITHUB_OUTPUT"
  return 0
}

backup() {
  mkdir -p "$BACKUP_DIR"
  local sha="${GITHUB_SHA:-manual}" # set -u: a hand run has no GITHUB_SHA
  local out="$BACKUP_DIR/strummy-$TARGET-pre-migrate-$(date +%Y%m%d-%H%M%S)-${sha:0:8}.dump"
  docker exec "$CONTAINER" pg_dump -U postgres -d postgres -Fc > "$out"
  echo "Backup: $out ($(du -h "$out" | cut -f1))"
  # Keep the newest pre-migrate dumps: 20 for prod, 5 for dev (~700 MB database);
  # offsite backups are separate.
  local keep=20
  [ "$TARGET" = "dev" ] && keep=5
  ls -1t "$BACKUP_DIR"/strummy-"$TARGET"-pre-migrate-*.dump 2>/dev/null | tail -n +$((keep + 1)) | xargs -r rm --
}

apply() {
  local file
  [ "${#PENDING[@]}" -eq 0 ] && { echo "Nothing pending on $TARGET."; return 0; }
  check_batch_size
  for file in "${PENDING[@]}"; do
    if is_destructive "$file" && [ "${MIGRATE_ALLOW_DESTRUCTIVE:-false}" != "true" ]; then
      echo "REFUSING: $(basename "$file") is destructive and was not approved." >&2
      exit 1
    fi
  done
  # StrummyTest needs none: refresh.sh rebuilds it from production's backup.
  [ "$TARGET" != "test" ] && backup
  local wrap
  for file in "${PENDING[@]}"; do
    echo "Applying $(basename "$file") to $TARGET…"
    # One transaction per file — unless the file manages its own: an inner
    # COMMIT would end psql's outer transaction early. A lock we cannot get in
    # 5 s aborts the file instead of queueing every query behind it on a live DB.
    wrap=(--single-transaction)
    grep -qiE '^[[:space:]]*(begin|commit)[[:space:]]*;' "$file" && wrap=()
    docker exec -i -e PGOPTIONS='-c lock_timeout=5s -c statement_timeout=120s' "$CONTAINER" \
      psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "${wrap[@]}" < "$file"
    record "$file"
  done
  echo "Applied ${#PENDING[@]} migration(s) to $TARGET."
}

baseline() {
  local upto="${1:?baseline needs a version, e.g. 20261019120000}" file count=0
  # fd 3: record() runs `docker exec -i`, which would read the list from stdin.
  while IFS= read -r file <&3; do
    [[ "$(version_of "$file")" > "$upto" ]] && continue
    record "$file"
    count=$((count + 1))
  done 3< <(find "$MIGRATIONS_DIR" -maxdepth 1 -name '2*.sql' | sort)
  echo "Recorded $count migration(s) ≤ $upto on $TARGET as applied (nothing was run)."
}

classify() {
  local file sql reasons
  for file in "$@"; do
    sql="$(normalized "$file")"
    reasons="$(grep -oE "$DESTRUCTIVE_RE" <<<"$sql" | sed -E 's/^[^a-z]//; s/[[:space:]]+/ /g; s/ $//' | sort -u; dropped_without_recreate "$sql")"
    if [ -n "$reasons" ]; then
      echo "NEEDS APPROVAL $(basename "$file"): $(tr '\n' ';' <<<"$reasons" | sed 's/;$//')"
    else
      echo "additive $(basename "$file")"
    fi
  done
}

if [ "${CLASSIFY_ONLY:-0}" = 1 ]; then
  shift
  classify "$@"
  exit 0
fi

# Re-record one already-applied file after a human checked its edit is harmless
# (e.g. a comment). Never runs the file.
accept() {
  local version file
  [ "$#" -gt 0 ] || { echo "accept needs one or more versions, e.g. 20260723000001" >&2; exit 2; }
  for version in "$@"; do
    file="$(find "$MIGRATIONS_DIR" -maxdepth 1 -name "${version}_*.sql" | head -1)"
    [ -n "$file" ] || { echo "No migration file for $version" >&2; exit 1; }
    record "$file"
    echo "Accepted $(basename "$file") on $TARGET as-is (nothing was run)."
  done
}

# Running, not merely existing: the 2026-10-20 stack rename left the old
# containers stopped under the old name.
[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" = "true" ] ||
  { echo "Container $CONTAINER is not running." >&2; exit 1; }
# scripts/test-stack/refresh.sh wipes and rebuilds StrummyTest under this lock
# (and calls this script itself, with STRUMMY_TEST_LOCKED set). Wait for it.
if [ "$TARGET" = "test" ] && [ -z "${STRUMMY_TEST_LOCKED:-}" ]; then
  exec 9>"${STRUMMY_TEST_DIR:-$HOME/strummy-test}/.lock"
  flock -w 900 9 || { echo "StrummyTest is being refreshed (lock held > 15 min)." >&2; exit 1; }
fi
ensure_bookkeeping

case "$MODE" in
  plan) collect_pending && plan ;;
  apply) collect_pending && apply ;;
  baseline) baseline "${3:-}" ;;
  accept) shift 2; accept "$@" ;;
  *) echo "mode must be plan, apply or baseline" >&2; exit 2 ;;
esac
