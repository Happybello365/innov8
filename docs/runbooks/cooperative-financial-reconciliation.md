# Runbook: Cooperative financial reconciliation

**Audience:** cooperative record keepers (Part A) and innov8 operators (Part B).

**Prerequisites**

- Part A: the cooperative's trade list, public wallet address, approval log, and a Stellar explorer for the correct network.
- Part B: an admin session, access to backend logs, and read access to the trade database.

Run Part A weekly and at month end. Reconciliation is read-only: never move funds or edit a status just to make totals agree.

## Part A: Cooperative reconciliation

1. **Set the period.** Record start and end times in UTC, the opening balance, and the asset.
2. **List trades** where the cooperative is buyer or seller. The trades API accepts a status filter:
   ```bash
   curl "https://<host>/trades?status=FUNDED&page=1&limit=100" -H "Authorization: Bearer <jwt>"
   ```
3. **Match each trade** to its transaction hashes and approval log entry.
4. **Classify the amount** using the [trade status](../trade-status-lifecycle.md):

   | Status | Treatment |
   |---|---|
   | `PENDING_SIGNATURE`, `CREATED` | No escrow movement |
   | `FUNDED`, `DELIVERED`, `DISPUTED` | Held in escrow; not wallet balance |
   | `COMPLETED` | Use the actual on-chain payouts, including fees and any dispute split |
   | `CANCELLED` | Match any deposit to its refund |
   | `EXPIRED` | If it was funded, treat as outstanding until a refund is seen on-chain |

5. **Calculate the expected wallet balance:**
   ```text
   closing = opening + receipts + refunds + other transfers in
             - deposits - other transfers out
   ```
   Use net seller receipts so the platform fee is not deducted twice. Track XLM network fees separately.
6. **Compare** with the on-chain balance. `GET /wallet/balance` returns the signed-in wallet's current balance; use the explorer for a past cut-off.
7. **Record** the difference, explanation, preparer, and reviewer. The reviewer should not be the preparer.

**Success:** every movement has a trade or approved reason, every open escrow amount is listed, and the difference is zero.

## Part B: Platform reconciliation

| Job | Schedule (UTC) | Compares |
|---|---|---|
| `reconciliation` | 02:00 daily | Party wallet balances with the sum of their active trades |
| `treasury-reconciliation` | 03:00 daily | Escrow contract balance with all active trade amounts |

Active means `FUNDED`, `DELIVERED`, or `DISPUTED`. Code: [`dailyReconciliation.service.ts`](../../backend/src/services/dailyReconciliation.service.ts) and [`treasuryReconciliation.service.ts`](../../backend/src/services/treasuryReconciliation.service.ts).

### Known limitations

Do not treat a quiet alert channel as proof that balances agree. In the current code:

- `StellarService.getAccountBalance` accepts only `G...` account addresses. With a `C...` escrow contract ID, the treasury job and `GET /treasury/balance` fail.
- Both jobs parse the on-chain balance as a whole number, but Horizon returns decimals such as `100.0000000`. The account sweep logs `Failed to check account drift` per wallet and can still report completion with no drift.
- The treasury alert IDs are not in [`alertRegistry.ts`](../../backend/src/config/alertRegistry.ts).

Until these are fixed, read the contract's token balance from a Stellar explorer and compare it with the active trade total manually.

### Configuration

| Variable | Default | Effect |
|---|---:|---|
| `RECONCILIATION_WARNING_THRESHOLD_BPS` | `100` | Drift above 1% is a warning |
| `RECONCILIATION_CRITICAL_THRESHOLD_BPS` | `1000` | Drift above 10% is critical |
| `RECONCILIATION_CRON_ENABLED` | `true` | Enables the 02:00 job only |

### Check a result

1. Confirm the job is not paused:
   ```bash
   curl https://<host>/api/admin/jobs/treasury-reconciliation/status -H "Authorization: Bearer <admin-jwt>"
   ```
2. Find the completion log and note `reportId` (treasury) or `sweepId` (accounts), drift, and severity. Also search for per-account failures. Cached summaries last only minutes, so use logs for history.
3. Read the escrow contract's token balance from a Stellar explorer (see Known limitations).
4. Compare the contract state of active trades with the database, starting with trades changed since the last clean run.
5. Resolve uncertain payouts, which checks their transactions against the chain and updates intent records:
   ```bash
   curl -X POST https://<host>/api/admin/payouts/reconcile \
     -H "Authorization: Bearer <admin-jwt>" -H "Content-Type: application/json" \
     -d '{"limit": 100}'
   ```

### Interpret drift carefully

- Account drift is a heuristic. A wallet also holds unrelated funds, and deposited funds leave the buyer's wallet, so drift alone does not prove a loss.
- Escrow drift can include accrued fees, partial releases, clawbacks, or event lag. Explain these before declaring an incident.
- With an expected balance of zero, drift is reported as 0 bps. Check the absolute amount too.

## Failures and escalation

| Finding | Action |
|---|---|
| Missing hash or late event | Wait for processing, then recheck. Do not resubmit. |
| Unexplained cooperative difference | Send the coordinator the period, trade IDs, hashes, and amount the same day. |
| Reconciliation job failed | Check RPC, Redis, and database health and the job error. Treat the period as **not reconciled**. |
| Critical or unexplained escrow shortfall | Follow [incident response](./incident-response.md) immediately and preserve logs. |
| Unauthorised wallet transaction | Follow [wallet custody responsibilities](../cooperative-wallet-custody.md). |

Alert routing is described in the [alert routing policy](../alert-routing-policy.md). Corrections need a separate, approved change with its own audit record.

## Privacy and records

- Share trade IDs, hashes, and totals; omit member names, contact details, tokens, and evidence files.
- Keep completed reports in access-controlled storage, never in this repository or a public issue.
- Redact tokens from saved commands and logs.
