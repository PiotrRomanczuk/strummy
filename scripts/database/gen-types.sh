#!/usr/bin/env bash
# Regenerate database.types.ts — the single source of truth for DB types.
#
#   npm run db:types          regenerate in place
#   npm run db:types:check    fail if the committed file is stale (CI)
#
# Why this exists: four hand-maintained copies of these types used to drift
# from the schema and from each other, declaring columns the database did not
# have. `tsc` trusted them, so the query compiled and then failed at runtime
# with Postgres 42703 — which rejects the ENTIRE query. That caused at least
# seven production bugs. Generated output is the only thing that cannot lie.
#
# Generation runs against the DEV stack. It needs Docker (the Supabase CLI
# pulls a helper image), so on a machine without it, run this on `uwh` where
# the stacks live. TYPES_DB_CONTAINER / TYPES_DB_PORT pick another stack and
# TYPES_DB_NAME another database of it: CI generates from a scratch database
# built from the branch's own migrations (e2e.yml types-drift, #1100).
set -uo pipefail

OUT="database.types.ts"
CHECK=0
[ "${1:-}" = "--check" ] && CHECK=1
DB_CONTAINER="${TYPES_DB_CONTAINER:-supabase_db_StrummyDevelopment}"
DB_PORT="${TYPES_DB_PORT:-55322}"

DB_URL="${SUPABASE_DB_URL:-}"
if [ -z "$DB_URL" ]; then
  PW=$(docker exec "$DB_CONTAINER" printenv POSTGRES_PASSWORD 2>/dev/null | tr -d '\r\n')
  if [ -z "$PW" ]; then
    echo "Cannot reach $DB_CONTAINER." >&2
    echo "Set SUPABASE_DB_URL, or run this on uwh where the stacks live." >&2
    exit 2
  fi
  DB_URL="postgresql://postgres:${PW}@127.0.0.1:${DB_PORT}/${TYPES_DB_NAME:-postgres}"
fi

SUPABASE_BIN="$(command -v supabase || echo "$HOME/.local/bin/supabase")"
[ -x "$SUPABASE_BIN" ] || { echo "supabase CLI not found" >&2; exit 2; }

HEADER=$(sed -n '1,/^$/p' "$OUT" 2>/dev/null | grep '^//' || true)

TMP=$(mktemp) ERR=$(mktemp) NEW=$(mktemp)
trap 'rm -f "$TMP" "$ERR" "$NEW"' EXIT

# --schema is explicit on purpose: without it the CLI picks up
# supabase/config.toml when run from the repo root and emits extra schemas
# (graphql_public), so output depended on the working directory and CI
# disagreed with a local run. Pin it so the check is reproducible anywhere.
generate() {
  "$SUPABASE_BIN" gen types typescript --db-url "$DB_URL" --schema public > "$TMP" 2>> "$ERR"
}

# What the generator said, on stdout too: in an AI agent's session the CLI puts its
# error there. Never the database password (when docker does not start, the CLI
# prints its whole command, `--env PG_META_DB_URL=…` included), nor the signature
# in a download address.
generator_log() {
  local text hide="${DB_URL#*://*:}"
  hide="${hide%@*}"
  text=$(cat "$TMP" "$ERR" | tail -n 40)
  # `postgres`, the CLI's public default, is also the role and in the image's name.
  [ "$hide" = postgres ] || text="${text//"$hide"/<hidden>}"
  sed -E -e 's#postgres(ql)?://[^[:space:]]*#<database url>#g' \
    -e 's#(https?://[^[:space:]"?]*)\?[^[:space:]"]*#\1?<query>#g' <<< "$text"
}

generate
STATUS=$?

# One retry, for one refusal only. CLI 2.107.0 downloads its generator image from
# public.ecr.aws even when SUPABASE_INTERNAL_IMAGE_REGISTRY says ghcr.io
# (supabase/cli#5785), and that registry refuses an address over its quota; hosted
# runners share theirs. Such an address is refused on every repeat (seen
# 2026-12-23), so the retry takes the same image, by digest, from Docker Hub, the
# only other registry this command accepts. Remove this with the move to a CLI that
# needs no image (2.122.1 does not).
if [ "$STATUS" -ne 0 ] && grep -qE '(registry|toomanyrequests): (Data limit|Rate) exceeded' "$ERR"; then
  echo "::warning::public.ecr.aws refused the type generator's image. Retrying ONCE from Docker Hub." >&2
  SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io generate
  STATUS=$?
fi

if [ "$STATUS" -ne 0 ] || [ ! -s "$TMP" ]; then
  echo "Type generation produced no output (exit $STATUS). The generator said:" >&2
  generator_log >&2
  exit 2
fi

{ [ -n "$HEADER" ] && printf '%s\n\n' "$HEADER"; cat "$TMP"; } > "$NEW"

if [ "$CHECK" = "1" ]; then
  if diff -q "$OUT" "$NEW" >/dev/null 2>&1; then
    echo "database.types.ts is up to date with the schema."
    exit 0
  fi
  echo "DRIFT: database.types.ts does not match the live schema." >&2
  echo "Run 'npm run db:types' and commit the result." >&2
  diff "$OUT" "$NEW" | head -40 >&2
  exit 1
fi

mv "$NEW" "$OUT"
echo "Regenerated $OUT"
