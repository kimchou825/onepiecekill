#!/bin/sh
# Netlify skips a build on exit 0. Build on first deploy, manual retries of
# the same revision, and any failure to compare against the previous build.
if [ -z "$CACHED_COMMIT_REF" ] || [ -z "$COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ]; then
  exit 1
fi

# A cached deployment may still use the old root-level modules. Only ignore
# their import path change when comparing across the directory move.
previous_dir=src/js/
set --
if git cat-file -e "$CACHED_COMMIT_REF:game.js" 2>/dev/null; then
  previous_dir=
  set -- -I "^import (game|stats) from '([.][.]/)+(src/js/)?(game|stats)[.]js';$"
fi
git diff --exit-code "$@" "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  netlify/ ':(exclude)netlify/ignore.sh' netlify.toml package.json package-lock.json >/dev/null || exit 1

# The roster comes from GitHub at runtime. Check identity distribution, former names,
# totals and validSeats. Compare those inputs without running code from either revision
# or requiring Node before Netlify has installed the build environment.
report_inputs() {
  git show "$1:${2}game.js" | awk '
    /^  const identities = / { print; ids++ }
    END { if (ids != 1) exit 1 }
  ' || return 1
  git show "$1:${2}stats.js" | awk '
    /^  const roles = / { print; roles++ }
    /^  const scored = / { print; scored++ }
    /^  const renamed = / { mapping=1 }
    mapping { print }
    /^  const currentName = / && mapping { mapping=0; names++ }
    /^  function (validSeats|totals)\(/ { inside=1; validators++ }
    inside { print }
    /^  }$/ { inside=0 }
    END { if (roles != 1 || scored != 1 || names != 1 || mapping || validators != 2 || inside) exit 1 }
  '
}

git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- src/js/game.js src/js/stats.js && exit 0
previous=$(report_inputs "$CACHED_COMMIT_REF" "$previous_dir") || exit 1
current=$(report_inputs "$COMMIT_REF" src/js/) || exit 1
[ "$previous" = "$current" ]
