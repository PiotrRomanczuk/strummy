#!/usr/bin/env bash
# Tags a push to main as a release and publishes its GitHub Release
# (owner decision 2026-12-16). Every merge into main is a release, hotfixes
# included: release-2026-12-16, then release-2026-12-16-2 the same day. The date is
# Warsaw's. Running it twice for one commit does nothing the second time.
#
#   RELEASE_SHA=<commit> GH_REPO=owner/name bash scripts/ci/release-tag.sh
#
# Needs the tags in the checkout (fetch-depth: 0).
set -euo pipefail

: "${RELEASE_SHA:?}"

existing="$(git tag --points-at "$RELEASE_SHA" --list 'release-*' | head -n 1)"
if [ -n "$existing" ]; then
  echo "$RELEASE_SHA is already $existing."
  exit 0
fi

day="release-${RELEASE_DATE:-$(TZ=Europe/Warsaw date +%F)}"
tag="$day"
n=2
while git rev-parse --quiet --verify "refs/tags/$tag" >/dev/null; do
  tag="$day-$n"
  n=$((n + 1))
done

# Notes list the PRs since the previous release. Without one, GitHub picks the start.
previous="$(git tag --merged "$RELEASE_SHA" --list 'release-*' --sort=-version:refname | head -n 1)"
notes=(--generate-notes)
[ -z "$previous" ] || notes+=(--notes-start-tag "$previous")

# A release that piled up for weeks can exceed the size GitHub accepts for
# notes; the tag matters more than the list, so fall back to a plain line.
gh release create "$tag" --target "$RELEASE_SHA" --title "$tag" --latest "${notes[@]}" ||
  gh release create "$tag" --target "$RELEASE_SHA" --title "$tag" --latest \
    --notes "Production release of $RELEASE_SHA${previous:+, after $previous}."

echo "Released $tag at $RELEASE_SHA."
