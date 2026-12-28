#!/usr/bin/env bash
# staging-reset-rehearsal.sh — exercise staging-reset-data.sh on a disposable
# LOCAL database that already has the schema. Its data is destroyed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
reset=./scripts/staging-reset-data.sh
url="${STAGING_DATABASE_URL:?}"
[[ "$url" =~ @(localhost|127\.0\.0\.1)(:[0-9]+)?/ ]] || { echo "Rehearsal is local only" >&2; exit 1; }
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp:?}"' EXIT
export STAGING_BACKUP_DIR="$tmp/first"

query() { psql "$url" -X -q -v ON_ERROR_STOP=1 -At -c "$1"; }
expect() { # expect TOTAL_USERS DRIFTED_USERS LABEL
  local got
  got="$(query "SELECT count(*) || ' ' || count(*) FILTER (WHERE \"displayName\" = 'drifted') FROM \"User\"")"
  [[ "$got" == "$1 $2" ]] || { echo "FAIL: $3 (got $got)" >&2; exit 1; }
  echo "PASS: $3"
}

$reset --apply
expect 5 0 "reset seeds synthetic data"

query "UPDATE \"User\" SET \"displayName\" = 'drifted'"
$reset
expect 5 5 "plan changes nothing"

# A seed that fails after the truncate must bring the drifted data back.
mkdir -p "$tmp/broken/node_modules/.bin"
printf '#!/bin/sh\nexit 1\n' > "$tmp/broken/node_modules/.bin/tsx"
chmod +x "$tmp/broken/node_modules/.bin/tsx"
if STAGING_SEED_DIR="$tmp/broken" $reset --apply; then echo "FAIL: broken seed passed" >&2; exit 1; fi
expect 5 5 "failed reset rolls back"

export STAGING_BACKUP_DIR="$tmp/second"
$reset --apply
expect 5 0 "reset clears drifted data"
$reset --restore "$STAGING_BACKUP_DIR"/*.dump
expect 5 5 "manual restore works"
