# Cooperative Financial Reconciliation Runbook

**Audience:** cooperative finance leads, and the innov8 operators who support them.
**Purpose:** confirm that a cooperative's own records, the innov8 database, and the Stellar ledger agree on every trade. The ledger is authoritative for funds.

## Prerequisites

- The cooperative's public wallet address and its own record of trades (sales, deliveries, bank or cash records).
- A signed-in innov8 account that is party to the trades being checked.
- A Stellar explorer set to the same network as the deployment (testnet for the pilot).
- Operators only: admin access and backend log access.

No step needs a recovery phrase or private key. See [wallet custody responsibilities](../cooperative-wallet-custody.md).

## Workflow (cooperative)

Run weekly, and at month end. Have someone other than the wallet signer do it where possible.

1. **Fix the period.** Record the start and end in UTC and the wallet address.
2. **List the trades.** For each, record trade ID, role (buyer or seller), amount, status, and `fundedAt` / `completedAt` where present.
3. **Match each trade to the ledger** using the table below.
4. **Account for fees and splits.** The seller receives the amount less the platform fee. Disputed trades follow the resolution split. Staged trades can have several releases.
5. **Compare totals.** Opening balance + receipts - payments - network fees should equal the closing wallet balance, per asset. Never add different assets together.
6. **Record exceptions** with trade ID, transaction hash, expected amount, actual amount, and difference.
7. **Sign off** by the preparer and a second reviewer. Keep the record with the cooperative's accounts.

| Status | Expected on the ledger |
| --- | --- |
| `PENDING_SIGNATURE`, `CREATED` | No deposit |
| `FUNDED`, `DELIVERED`, `DISPUTED` | Deposit into escrow; any staged releases already paid |
| `COMPLETED` | Payout to the seller, or the dispute split |
| `CANCELLED` | Refund to the buyer if the trade had been funded |
| `EXPIRED` | **Not proof of a refund.** Find the refund transaction |

See the [trade status reference](../trade-status-lifecycle.md) for exact meanings.

## Operator checks

| Check | Source | Schedule |
| --- | --- | --- |
| Account sweep | [`dailyReconciliation.service.ts`](../../backend/src/services/dailyReconciliation.service.ts) | 02:00 UTC, if `RECONCILIATION_CRON_ENABLED` |
| Escrow balance vs. active trades | [`treasuryReconciliation.service.ts`](../../backend/src/services/treasuryReconciliation.service.ts) | 03:00 UTC |
| Unresolved payouts | `GET /api/admin/payouts/pending`, `POST /api/admin/payouts/reconcile` | On demand |
| One stream | `POST /api/admin/streams/:id/reconcile` | On demand |

Drift is a warning above `RECONCILIATION_WARNING_THRESHOLD_BPS` (default 100, or 1%) and critical above `RECONCILIATION_CRITICAL_THRESHOLD_BPS` (default 1000, or 10%).

### Known limitations

As of this writing, **do not treat a quiet automated job as a clean reconciliation**. Complete the manual workflow.

- The escrow check passes a contract ID to `getAccountBalance`, which accepts only account (`G...`) public keys and rejects anything else.
- Its `treasury_reconciliation_*` alert types are not in the [alert registry](../../backend/src/config/alertRegistry.ts).
- The account sweep parses Horizon's decimal balances as integers. Accounts that fail are logged and skipped, but still counted in `accountsChecked`.
- The account sweep compares wallet balances with amounts held in escrow. These are different quantities, so reported drift needs manual confirmation.
- Drift is reported as 0 bps when the database total is zero, even if funds remain on-chain.
- Escrow can legitimately exceed active trades because of accrued fees and `EXPIRED` trades awaiting refund.
- Alerts are sent only when an alert webhook is configured.

## Outcomes and escalation

**Success:** every trade is matched, each asset's difference is zero, and two people have signed off.

| Finding | Action |
| --- | --- |
| Status is behind the ledger | Wait for event processing, recheck, then report the trade ID and transaction hash |
| Expired, funded trade with no refund | Buyer or seller can call the contract's `claim_expiry_refund`; ask support for help |
| Payout pending or unknown | Operator reconciles payouts. **Do not pay again** until the first transaction's result is known |
| Amount differs from the agreement | Stop related releases and escalate |
| Unrecognised transfer from the wallet | Treat as compromise; follow [wallet custody](../cooperative-wallet-custody.md#suspected-compromise) immediately |

Escalate unexplained differences to the innov8 pilot coordinator the same day. Operators follow [incident response](./incident-response.md) for suspected loss of funds. Never edit database rows to make totals agree.

## Privacy

- Share only trade IDs, transaction hashes, amounts, and the difference. Leave out names, phone numbers, driver details, and evidence.
- A wallet address linked to a cooperative's name reveals its transaction history. Restrict access to working papers.
- Never put recovery phrases, private keys, or access tokens in a report. Report exposure through [SECURITY.md](../../SECURITY.md).
