# Trade status lifecycle reference

**Audience:** cooperative coordinators, support staff, mediators, and contributors who read or change trade status.

**Prerequisites:** a trade ID and access to that trade as buyer, seller, or authorised staff. API details are in [api/trades.md](./api/trades.md).

## Where status lives

The escrow contract is authoritative for funds. The backend mirrors contract events into PostgreSQL, so it can briefly lag the chain.

| Layer | Statuses | Source |
|---|---|---|
| Contract | `Created`, `Funded`, `Delivered`, `Completed`, `Disputed`, `Cancelled` | [`lib.rs`](../contracts/amana_escrow/src/lib.rs) |
| Backend | The six above in upper case, plus `PENDING_SIGNATURE` and `EXPIRED` | [`schema.prisma`](../backend/prisma/schema.prisma) |

`PENDING_SIGNATURE` and `EXPIRED` are off-chain only. Frontend and mobile use their own display labels (for example `SETTLED` or `IN TRANSIT`); quote the backend status in support requests.

## Statuses

| Status | Meaning | Funds in escrow? | Next step |
|---|---|---|---|
| `PENDING_SIGNATURE` | Record created; creation transaction not yet confirmed | No | Sign the transaction |
| `CREATED` | Trade exists on-chain | No | Buyer deposits, or a party cancels |
| `FUNDED` | Buyer's deposit is locked | Yes | Deliver, dispute, or cancel |
| `DELIVERED` | Delivery confirmed | Yes | Release funds |
| `DISPUTED` | Escrow frozen for mediation | Yes | Mediator resolves |
| `COMPLETED` | Released, or dispute settled | No | None (terminal) |
| `CANCELLED` | Cancelled; any deposit handled by the cancelling operation | No | None (terminal) |
| `EXPIRED` | Backend deadline passed | **Possibly**, if previously `FUNDED` | Confirm the on-chain refund |

## Normal workflow

```text
PENDING_SIGNATURE -> CREATED -> FUNDED -> DELIVERED -> COMPLETED
                        |          |
                        |          +-> DISPUTED -> COMPLETED
                        |          +-> CANCELLED
                        +-> CANCELLED
```

| Change | Contract function | API route that prepares it |
|---|---|---|
| Create | `create_trade` | `POST /trades` |
| `CREATED` to `FUNDED` | `deposit` | `POST /trades/:id/deposit` |
| `FUNDED` to `DELIVERED` | `confirm_delivery` | `POST /trades/:id/confirm` |
| `DELIVERED` to `COMPLETED` | `release_funds` | `POST /trades/:id/release` |
| `FUNDED` to `DISPUTED` | `initiate_dispute` | `POST /trades/:id/dispute` |
| `DISPUTED` to `COMPLETED` | `resolve_dispute` | Mediator workflow |

Building a transaction does not change status. Status changes after the signed transaction succeeds and its event is processed.

### Rules that are easy to miss

- **Cancelling a funded trade** needs both buyer and seller to call `cancel_trade`, unless the contract admin does. After one request it stays `Funded`.
- **Disputes** can only be opened on-chain from `Funded`. The backend event handler also tolerates `DELIVERED` as a predecessor, but the contract rejects that call.
- **`PENDING_SIGNATURE` records** are not advanced by the `TradeCreated` event handler, which has no allowed predecessor for an existing record. If one stays pending after the transaction succeeds, check the contract and escalate; do not create the trade again.
- **On-chain cancellations** have no matching handler in [`eventHandlers.ts`](../backend/src/services/eventHandlers.ts), so the backend can keep showing the earlier status. Check the contract; an admin can then correct the record with a reason.
- **Staged releases** may pay out in parts; the trade completes only after the final release.
- **Expiry** is applied by the backend sweeper to `PENDING_SIGNATURE`, `CREATED`, and `FUNDED` trades. Marking a trade `EXPIRED` does not itself move funds.
- **Admin batch updates** follow `VALID_TRANSITIONS` in [`admin.trades.batch.routes.ts`](../backend/src/routes/admin.trades.batch.routes.ts), support `dryRun`, and require a reason for `COMPLETED` and `CANCELLED`. They change the database, not the escrow.

Dispute records have a separate status: `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `CLOSED`. See [`disputeTransitions.ts`](../backend/src/services/disputeTransitions.ts).

## Failures and escalation

| Symptom | Action |
|---|---|
| Transaction succeeded, status unchanged | Wait for event processing and refresh. Do not sign again. If it persists, escalate with the transaction hash. |
| Transaction failed or was rejected | Status should be unchanged. Check the [contract error codes](./contract-error-codes.md) before retrying. |
| `EXPIRED` after funding, no refund | Escalate as a funds issue with the trade ID. |
| Database and contract disagree | Trust the contract for funds; follow the [reconciliation runbook](./runbooks/cooperative-financial-reconciliation.md). |

Use an admin status update only after confirming the contract state, never to hide a mismatch. For suspected loss of funds, follow [incident response](./runbooks/incident-response.md).

## Privacy

Share only the trade ID, status, and transaction hash. Leave out names, phone numbers, evidence files, and wallet secrets. Public addresses can still identify a cooperative's activity, so do not post them in public channels.

## Maintaining this guide

Update this page whenever the contract enum, Prisma enum, or transition rules change.
