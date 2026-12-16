#!/bin/sh
# Netlify skips a build on exit 0. Build on first deploy, manual retries of
# the same revision, and any failure to compare against the previous build.
if [ -z "$CACHED_COMMIT_REF" ] || [ -z "$COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ]; then
  exit 1
fi

# The filter itself is not part of the deployed service.
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  netlify/ ':(exclude)netlify/ignore.sh' netlify.toml package.json package-lock.json || exit 1

# The service consumes general names, the identity distribution, totals and
# validSeats. Compare those inputs without running code from either revision
# or requiring Node before Netlify has installed the build environment.
report_inputs() {
  git show "$1:game.js" | awk '
    /^  const identities = / { print; ids++ }
    /^  generals[.]push\(\{/ { entries++ }
    /^    name:\047[^\047]+\047,/ { split($0, fields, /\047/); print fields[2]; names++ }
    END { if (ids != 1 || names < 8 || names != entries) exit 1 }
  ' || return 1
  git show "$1:stats.js" | awk '
    /^  const roles = / { print; roles++ }
    /^  function (validSeats|totals)\(/ { inside=1; validators++ }
    inside { print }
    /^  }$/ { inside=0 }
    END { if (roles != 1 || validators != 2 || inside) exit 1 }
  '
}

git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- game.js stats.js && exit 0
previous=$(report_inputs "$CACHED_COMMIT_REF") || exit 1
current=$(report_inputs "$COMMIT_REF") || exit 1
[ "$previous" = "$current" ]
