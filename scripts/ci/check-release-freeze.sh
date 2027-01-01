#!/usr/bin/env bash
# What may enter `test`, the release branch (owner decision 2026-12-16,
# .claude/rules/branch-safety.md "A release"). A release is frozen while the
# open test -> main PR carries the label `release-frozen`.
#
#   dev               a new scope: refused while a release is frozen
#   fix/*, hotfix/*   corrections found on test: always allowed
#   main              a hotfix coming back: always allowed
#   anything else     refused: it goes through dev
#
#   BASE_REF=test HEAD_REF=dev GH_REPO=owner/name bash scripts/ci/check-release-freeze.sh
#
# If GitHub cannot be asked, the check fails: an unknown freeze is a freeze.
set -euo pipefail

: "${BASE_REF:?}" "${HEAD_REF:?}"
LABEL=release-frozen

if [ "$BASE_REF" != test ]; then
  echo "Base is $BASE_REF, not test: nothing to check."
  exit 0
fi

case "$HEAD_REF" in
  main | fix/* | hotfix/*)
    echo "$HEAD_REF may enter test at any time."
    ;;
  dev)
    # Labels are filtered here, not with --label: that flag goes through
    # GitHub's search index, which lags behind a label just added.
    frozen="$(gh pr list --base main --head test --state open --json number,labels \
      --jq "[.[] | select(any(.labels[]; .name == \"$LABEL\")) | .number] | first // empty")"
    if [ -n "$frozen" ]; then
      echo "::error::Release #$frozen is frozen (label $LABEL): dev waits until it reaches main. A correction goes fix/* -> test." >&2
      exit 1
    fi
    echo "No frozen release: dev may enter test."
    ;;
  *)
    echo "::error::$HEAD_REF cannot go straight into test. New work goes into dev; a correction of the release is a fix/* branch cut from test." >&2
    exit 1
    ;;
esac
