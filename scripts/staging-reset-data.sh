#!/usr/bin/env bash
# staging-reset-data.sh — replace staging data with the synthetic staging seed.
#
# Usage:
#   ./scripts/staging-reset-data.sh                 # plan only, changes nothing
#   ./scripts/staging-reset-data.sh --apply         # back up, reset, seed, verify
#   ./scripts/staging-reset-data.sh --restore FILE  # restore a backup
#
# Env: STAGING_DATABASE_URL (required)
#      STAGING_DB_ALLOWED_HOST  the one non-local host this may touch
#      STAGING_BACKUP_DIR       where backups are kept (default: new temp dir)
#      STAGING_SEED_DIR         directory holding prisma/ and node_modules (default: backend)
# Runbook: docs/runbooks/staging-data-reset.md
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
seed_dir="${STAGING_SEED_DIR:-$root/backend}"
fail() { echo "::error title=Staging data reset failed::$1" >&2; exit 1; }

mode=plan
case "${1:-}" in
  "") ;;
  --apply) mode=apply ;;
  --restore) mode=restore; backup="${2:-}"; [[ -f "$backup" ]] || fail "--restore needs an existing backup file." ;;
  *) echo "Unknown option: $1" >&2; exit 2 ;;
esac

# Fail closed: only a database named amana_staging, on localhost or the one allowed host.
url="${STAGING_DATABASE_URL:-}"
[[ -n "$url" ]] || fail "STAGING_DATABASE_URL is not set."
re='^postgres(ql)?://[^@/?#]+@([A-Za-z0-9.-]+)(:[0-9]+)?/([A-Za-z0-9_-]+)(\?([^#]*))?$'
[[ "$url" =~ $re ]] || fail "STAGING_DATABASE_URL is not a supported PostgreSQL URL."
host="${BASH_REMATCH[2]}" db="${BASH_REMATCH[4]}" query="${BASH_REMATCH[6]:-}"
[[ "$db" == "amana_staging" ]] || fail "Refusing: the database must be named amana_staging."
case "$host" in
  localhost|127.0.0.1) ;;
  *) [[ -n "${STAGING_DB_ALLOWED_HOST:-}" && "$host" == "$STAGING_DB_ALLOWED_HOST" ]] \
       || fail "Refusing: the host is neither local nor STAGING_DB_ALLOWED_HOST." ;;
esac
# Query options can redirect a connection (?host=...), so allow only known-safe ones.
IFS='&' read -ra options <<< "$query"
for option in "${options[@]}"; do
  case "$option" in
    ""|schema=public) ;;
    sslmode=require|sslmode=prefer|sslmode=disable) export PGSSLMODE="${option#sslmode=}" ;;
    *) fail "Refusing: unsupported option in STAGING_DATABASE_URL." ;;
  esac
done
pg_url="${url%%\?*}"

sql() { psql "$pg_url" -X -q -v ON_ERROR_STOP=1 -At -c "$1"; }
restore() { pg_restore --dbname="$pg_url" --clean --if-exists --no-owner --no-privileges --single-transaction "$1"; }

if [[ "$mode" == restore ]]; then
  restore "$backup" || fail "Restore failed; it is transactional, so the data was left as it was."
  echo "✓ Restored staging from backup"
  exit 0
fi

tables="$(sql "SELECT string_agg(format('%I.%I', schemaname, tablename), ', ' ORDER BY tablename) FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'")"
[[ -n "$tables" ]] || fail "No application tables found. Run migrations first."
echo "Target: $db. Tables to clear: $tables"
if [[ "$mode" == plan ]]; then
  echo "Plan only; nothing changed. Re-run with --apply to reset."
  exit 0
fi

umask 077
backup_dir="${STAGING_BACKUP_DIR:-$(mktemp -d)}"
mkdir -p "$backup_dir"
backup="$backup_dir/amana_staging-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
pg_dump "$pg_url" --schema=public --format=custom --file="$backup" || fail "Backup failed; nothing was changed."
echo "→ Backup: $backup"

reset() {
  sql "TRUNCATE TABLE $tables RESTART IDENTITY CASCADE" || return 1
  (cd "$seed_dir" && DATABASE_URL="$url" node_modules/.bin/tsx prisma/seed.staging.ts) || return 1
  local counts
  counts="$(sql 'SELECT (SELECT count(*) FROM "User") || chr(58) || (SELECT count(*) FROM "Trade")')" || return 1
  [[ "$counts" == "5:8" ]] || { echo "Expected 5 users and 8 trades, found $counts" >&2; return 1; }
}
if ! reset; then
  echo "→ Reset failed; restoring the backup" >&2
  restore "$backup" || fail "Reset AND rollback failed. Restore manually with --restore $backup."
  fail "Reset failed; the previous data was restored."
fi
echo "✓ Staging reset to the synthetic seed. Roll back with --restore $backup"
