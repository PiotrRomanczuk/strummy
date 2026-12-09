#!/usr/bin/env bash
# Job summary for the hosted schema checks in e2e.yml (#3424): where the
# runner minutes went. Reads the T_* timestamps the job's steps exported.
#
#   hosted-stack-summary.sh "<check name>"
set -uo pipefail

now=$(date +%s)
secs() { if [ -n "${1:-}" ] && [ -n "${2:-}" ]; then echo "$(($2 - $1)) s"; else echo "—"; fi; }

{
  echo "## $1 on a hosted runner"
  echo
  echo "| | |"
  echo "|---|---|"
  echo "| Checkout + CLI + stack pull/start | $(secs "${T_JOB:-}" "${T_MIGRATE:-}") |"
  echo "| Migrations on the stack | $(secs "${T_MIGRATE:-}" "${T_REPLAY:-}") |"
  echo "| Scratch replay (+ types) | $(secs "${T_REPLAY:-}" "${T_END:-}") |"
  echo "| Total, first step → summary | $(secs "${T_JOB:-}" "$now") |"
  echo "| Runner | \`ubuntu-latest\` → ${ImageOS:-?} ${ImageVersion:-?}, $(nproc) vCPU |"
} >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
