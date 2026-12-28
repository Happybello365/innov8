# Troubleshooting settlement reconciliation failures

**Audience:** backend on-call and admins investigating a payout or balance that
disagrees between the database and Stellar.
**Owner:** Backend lead. **Escalation:** Security lead, then platform on-call.

## Prerequisites

- An admin JWT, with admin routes enabled ([admin operations](../admin-operations.md)).
  POST requests may also need a CSRF token.
- Read access to backend logs and a Stellar explorer for the right network.
- The alert, job ID, trade ID or transaction hash that started this.

**Never re-send a payout to clear a mismatch.** The first one may have settled.

## 1. Identify the check

| Check | Schedule | Alert or signal |
| --- | --- | --- |
| Payout intents | On demand | Intents stuck in `PENDING` or `SUBMITTED` |
| Account sweep (`reconciliation` queue) | 02:00 UTC, if `RECONCILIATION_CRON_ENABLED` | `reconciliation_drift_warning`, `reconciliation_drift_critical`, `reconciliation_job_failure` |
| Treasury (`treasury-reconciliation` queue) | 03:00 UTC | `treasury_reconciliation_warning`, `treasury_reconciliation_critical` |
| Stream | On demand | `consistent: false` with a `mismatches` list |

Drift above `RECONCILIATION_WARNING_THRESHOLD_BPS` (default 100) is a warning;
above `RECONCILIATION_CRITICAL_THRESHOLD_BPS` (default 1000) it is critical. When
the expected balance is zero, drift is reported as 0 bps, so check the raw
`drift` too.

## 2. Check that the job ran

- `GET /api/admin/jobs/reconciliation/status` (or `treasury-reconciliation`) shows
  whether it is paused; `POST .../resume` resumes it.
- `GET /api/admin/dlq/reconciliation` lists failed sweeps, and
  `POST /api/admin/dlq/reconciliation/<jobId>/replay` retries one. The treasury
  queue is not exposed there; use its logs.
- Look for `Failed to check account drift`. The sweep skips accounts that error
  and still completes, so **no alert does not prove there is no drift**.

Known limitations, from reading the code on 2026-12-22:

- The treasury check passes the contract ID to a lookup that accepts only `G...`
  account keys. With a `C...` contract ID it fails with
  `Invalid Stellar public key`. That is a code defect, not evidence of drift.
- The account sweep parses balances as whole integers, so decimal values such as
  `100.00` error and that account is skipped.
- It also compares a wallet's whole balance with its active trades, so unrelated
  funds appear as drift.

Until these are fixed, confirm balances manually on-chain.

## 3. Resolve stuck payouts

1. List them: `GET /api/admin/payouts/pending`.
2. Look up each `txHash` in the explorer.
3. Reconcile: `POST /api/admin/payouts/reconcile` with
   `{"olderThanMs": 60000, "limit": 100}`. **This changes state:**

| Intent | Chain result | Outcome |
| --- | --- | --- |
| No `txHash` | Not applicable | `FAILED`; nothing was recorded as submitted |
| Has `txHash` | Success | `CONFIRMED`; must not be paid again |
| Has `txHash` | Failed | `FAILED`; may be retried through the normal flow |
| Has `txHash` | Not found | Unchanged; wait and repeat |

Keep `olderThanMs` at 60000 or more so in-flight payouts are left alone. If a
transaction stays not found, check RPC health and its retention window, and
confirm in an explorer before drawing any conclusion.

## 4. Investigate drift

1. For a stream, call `POST /api/admin/streams/<id>/reconcile`. It reports only
   and changes nothing. Compare `expected` with `actual`.
2. Check for missed events: `GET /admin/outbox/health` and `GET /admin/outbox/gaps`.
3. Compare the trade's status and amount with its on-chain transactions.
4. Fix the cause (replay the event or reconcile the intent). Do not edit
   balances or statuses by hand.

## 5. Confirm success

- `GET /api/admin/payouts/pending` no longer lists the intent.
- Each affected trade has exactly one successful on-chain payout.
- Stream reconciliation returns `consistent: true`, where relevant.
- The next scheduled job finishes with no per-account errors.

## Escalate

Follow [incident response](./incident-response.md) immediately for a suspected
double payout, an unexplained on-chain transfer, or confirmed critical drift.
Pause the affected flow first. Escalate to the Backend lead if an intent is still
unresolved after an hour. [Emergency clawback](./emergency-clawback.md) needs its
own approval and is not a reconciliation step.

## Privacy

Share trade IDs, job IDs, transaction hashes and shortened addresses only. Keep
names, contact details, full wallet lists, tokens and raw log exports out of
issues and chat, and store evidence in the restricted incident record.
