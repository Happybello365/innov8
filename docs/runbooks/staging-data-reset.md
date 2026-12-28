# Runbook: staging test-data reset

**Owner:** Backend lead. **Escalation:** platform on-call.

[`staging-data-reset.yml`](../../.github/workflows/staging-data-reset.yml) clears
every application table in staging and loads the synthetic
[staging seed](../../backend/prisma/seed.staging.ts). It first rehearses the
reset, a failure, and both rollback paths on a throwaway database.

## Configuration

| Setting | Kind | Purpose |
| --- | --- | --- |
| `STAGING_DATABASE_URL` | `staging` environment secret | Database to reset |
| `STAGING_DB_ALLOWED_HOST` | variable | The only non-local host accepted |
| `STAGING_RESET_ENABLED` | repository variable | `true` enables the Monday 04:00 UTC reset |

Until these are set, the schedule only rehearses. Add required reviewers to the
`staging` environment. For a manual reset, run the workflow with **apply** ticked.

## Local use

```bash
./scripts/staging-reset-install.sh .staging-seed
export STAGING_SEED_DIR="$PWD/.staging-seed"
export STAGING_DATABASE_URL=postgresql://...   # needs psql and pg_dump
./scripts/staging-reset-data.sh            # plan only
./scripts/staging-reset-data.sh --apply
./scripts/staging-reset-data.sh --restore <backup.dump>
```

The script refuses any database not named `amana_staging`, any unlisted host, and
URL options that could redirect the connection. It never prints the URL.

## Failure and recovery

- **Refused:** correct the named setting. Do not loosen the check.
- **Backup failed:** nothing changed. Check access, and that `pg_dump` is at least
  the server's version.
- **Reset failed, data restored:** staging is as it was. Usually the seed and the
  deployed schema differ; run migrations or fix the seed.
- **Reset and rollback failed:** staging may be empty. Restore the backup if you
  ran it locally; otherwise re-run once the cause is fixed.

In CI the backup lives only on the runner and disappears with it, so it covers
automatic rollback only. Reset locally if you need to keep a backup, treat the
file as confidential, and delete it afterwards. Pause staging writes during a
reset: anything written after the backup is lost on rollback. Redis is not reset.

**Known state (2026-12-22):** `prisma migrate deploy` fails on an empty database
(duplicate primary key on `JobHeartbeat`), so the rehearsal creates its schema
with `prisma db push`.
