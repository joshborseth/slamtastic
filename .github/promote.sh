#!/usr/bin/env bash
# Puts a build of main live. Run by .github/workflows/promote.yml.
#
#   BUILD  the commit, or nothing for the newest on main
#   BACK   true to go back to a build older than the live one
#
# The branch `production` is what is live. It only ever points at a commit of
# main that has passed CI. Safe to run again: what is done already stays as it is.
set -euo pipefail

stop() { echo "::error::$*"; exit 1; }
say() { echo "$*"; echo "$*" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }

git fetch -q --tags origin '+refs/heads/*:refs/remotes/origin/*'
sha=$(git rev-parse -q --verify --end-of-options "${BUILD:-origin/main}^{commit}") || stop "There is no commit '$BUILD'."
short=${sha:0:8}
git merge-base --is-ancestor "$sha" origin/main || stop "$short is not on main. Merge it first."

passed=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs?head_sha=$sha&branch=main&event=push&status=success" --jq .total_count)
[ "$passed" -gt 0 ] || stop "CI has not passed on main for $short. Wait for it, or pick a merge that has passed."

live=$(git rev-parse -q --verify refs/remotes/origin/production || true)
if [ -n "$live" ] && ! git merge-base --is-ancestor "$live" "$sha" && [ "${BACK:-}" != true ]; then
  stop "$short is older than what is live (${live:0:8}). Tick 'Go back' if you mean it."
fi

# A build keeps its number, so going back to one makes no new release.
tag=$(git tag --points-at "$sha" --list 'v[0-9]*' | head -n 1)
last=$(git tag --list 'v[0-9]*' --sort=-v:refname | head -n 1)
if [ -z "$tag" ]; then
  tag="v$((${last#v} + 1))"
  git tag "$tag" "$sha"
fi
git push -q --atomic --force-with-lease="refs/heads/production:$live" origin "$sha:refs/heads/production" "refs/tags/$tag"

# Without -S: what curl says of an error could name the server's address in a public log.
curl -fs -o /dev/null --retry 5 --retry-all-errors -X POST -H "Authorization: Bearer $DEPLOY_TOKEN" "$DEPLOY_URL" ||
  stop "production is now $tag ($short), but the server did not answer. Run this again once it is back."

if ! gh release view "$tag" > /dev/null 2>&1; then
  since=(); [ -z "$last" ] || [ "$last" = "$tag" ] || since=(--notes-start-tag "$last")
  gh release create "$tag" --verify-tag --title "$tag ($short)" --generate-notes "${since[@]}" ||
    echo "::warning::$tag is live, but its release notes could not be written."
fi
say "The production server was told to take $tag ($short). It goes live once nobody is in a match."
