#!/bin/sh
# Netlify skips a build on exit 0. Build on first deploy, manual retries of
# the same revision, and any failure to compare against the previous build.
if [ -z "$CACHED_COMMIT_REF" ] || [ -z "$COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ]; then
  exit 1
fi

# matches.mjs imports stats.js and game.js, which in turn requires deck.js.
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  netlify/ netlify.toml stats.js game.js deck.js package.json package-lock.json || exit 1
