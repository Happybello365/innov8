#!/usr/bin/env bash
# frontend-preview.sh — package, smoke-test and serve frontend PR previews.
#
# Usage:
#   ./scripts/frontend-preview.sh package OUT.tar.gz   # after `npm run build`
#   ./scripts/frontend-preview.sh smoke                # start, probe, stop
#   ./scripts/frontend-preview.sh serve IN.tar.gz SHA256
#
# Env: PREVIEW_PORT (3100), PREVIEW_TIMEOUT_SECONDS (60), FRONTEND_DIR
# Runbook: docs/runbooks/frontend-preview.md
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
frontend="${FRONTEND_DIR:-$root/frontend}"
port="${PREVIEW_PORT:-3100}"

fail() { echo "::error title=Frontend preview failed::$1" >&2; exit 1; }

case "${1:-}" in
  package)
    out="${2:?output path required}"
    [[ -f "$frontend/.next/BUILD_ID" ]] || fail "No production build found. Run npm run build in frontend/ first."
    tar -C "$frontend" --exclude=.next/cache -czf "$out" .next public package.json package-lock.json next.config.ts
    sha256sum "$out" | cut -d' ' -f1
    ;;
  smoke)
    log="$(mktemp)"
    cd "$frontend"
    node_modules/.bin/next start -H 127.0.0.1 -p "$port" > "$log" 2>&1 &
    pid=$!
    trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; rm -f "${log:?}"' EXIT
    deadline=$((SECONDS + ${PREVIEW_TIMEOUT_SECONDS:-60}))
    until curl -fsS -m 5 -o /dev/null "http://127.0.0.1:$port/" 2>/dev/null; do
      kill -0 "$pid" 2>/dev/null || { tail -40 "$log" >&2; fail "The preview server exited before it became healthy."; }
      (( SECONDS < deadline )) || { tail -40 "$log" >&2; fail "The preview did not return a successful response in time."; }
      sleep 1
    done
    # Another process on this port must not count as a healthy preview.
    kill -0 "$pid" 2>/dev/null || fail "Port $port is served by another process."
    echo "✓ Preview smoke test passed"
    ;;
  serve)
    archive="${2:?archive path required}"
    want="${3:?sha256 from the workflow summary required}"
    got="$(sha256sum "$archive" | cut -d' ' -f1)"
    [[ "$got" == "${want#sha256:}" ]] || fail "Digest mismatch: expected ${want#sha256:}, got $got. Refusing to run it."
    dir="$(mktemp -d)"
    trap 'rm -rf "${dir:?}"' EXIT
    tar -C "$dir" -xzf "$archive"
    cd "$dir"
    npm ci --omit=dev --ignore-scripts
    echo "→ http://127.0.0.1:$port (Ctrl+C stops it and deletes the preview)"
    node_modules/.bin/next start -H 127.0.0.1 -p "$port"
    ;;
  *) echo "Usage: $0 package OUT | smoke | serve ARCHIVE SHA256" >&2; exit 2 ;;
esac
