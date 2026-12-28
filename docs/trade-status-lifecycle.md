# Trade Status Lifecycle Reference

**Audience:** buyers, sellers, support staff, mediators, and contributors.
**Prerequisites:** a trade ID, and access as a party to the trade or as an admin. For investigations, the transaction hash.

The database status follows contract events and can briefly lag. The contract is authoritative for funds.

## Statuses

| Status | Meaning | Funds | Usual next step |
| --- | --- | --- | --- |
| `PENDING_SIGNATURE` | Prepared by the backend, awaiting an on-chain creation. Database only | None in escrow | Sign the creation |
| `CREATED` | Exists on-chain, not funded | None in escrow | Buyer deposits, or cancel |
| `FUNDED` | Buyer's deposit is in escrow | Held | Seller delivers; buyer confirms |
| `DELIVERED` | Buyer confirmed delivery | Held until release | Release funds |
| `DISPUTED` | A dispute is open | Held | Mediator resolves |
| `COMPLETED` | Released, or dispute resolved | Paid out | None (final) |
| `CANCELLED` | Trade ended | Refunded if it was funded | None (final) |
| `EXPIRED` | Deadline passed. Database only | **Refund may still be outstanding** | Confirm or claim the refund |

`COMPLETED` does not always mean the seller was paid in full: a resolved dispute also ends here, whatever the split.

## Normal workflow

```text
PENDING_SIGNATURE -> CREATED -> FUNDED -> DELIVERED -> COMPLETED
                                  |           |            ^
                                  +-----------+-> DISPUTED-+
```

| Contract event | From | To |
| --- | --- | --- |
| `TradeCreated` | No existing database row | `CREATED` |
| `TradeFunded` | `CREATED` | `FUNDED` |
| `DeliveryConfirmed` | `FUNDED` | `DELIVERED` |
| `FundsReleased` | `DELIVERED` | `COMPLETED` |
| `DisputeInitiated` | `FUNDED`, `DELIVERED` | `DISPUTED` |
| `DisputeResolved` | `DISPUTED` | `COMPLETED` |

Events arriving from any other status do not change it. Updates also check the trade's `version`, so concurrent changes cannot overwrite each other. Source: [`eventHandlers.ts`](../backend/src/services/eventHandlers.ts) and [`events.ts`](../backend/src/types/events.ts).

## Cancellation and expiry

| Contract action | Allowed from | Who |
| --- | --- | --- |
| `cancel_by_buyer` | Created | Buyer |
| `cancel_trade` | Created | Buyer, seller, or admin |
| `cancel_trade` | Funded | Both buyer and seller must request it, or admin alone |
| `refund` | Funded, Delivered | Seller |
| `claim_expiry_refund` | Funded, after the deadline | Buyer or seller |

All end as `Cancelled` on-chain, with any escrowed funds returned to the buyer. Source: [`lib.rs`](../contracts/amana_escrow/src/lib.rs).

The [expiry sweeper](../backend/src/services/tradeExpiry.service.ts) marks overdue `PENDING_SIGNATURE`, `CREATED`, and `FUNDED` trades `EXPIRED` in the database. It does not itself submit a refund. The contract has no `Expired` status.

Admins can also change status through the [batch route](../backend/src/routes/admin.trades.batch.routes.ts), which has its own transition table. That changes the database record, not the contract; confirm the on-chain state first.

## Known gaps

- `TradeCreated` has no predecessor rule, so it does not advance an existing `PENDING_SIGNATURE` row with the same trade ID.
- The event-to-status map has no cancellation event. A trade cancelled on-chain can still show its earlier status.

If the app and ledger disagree, rely on the ledger and report it.

## Failures and escalation

| Symptom | Action |
| --- | --- |
| Status unchanged after a transaction | Confirm the transaction succeeded, wait, and refresh. Do not submit it again |
| Still behind the ledger | Send support the trade ID and transaction hash |
| `EXPIRED` but no refund | Check the contract, then use `claim_expiry_refund` if still Funded |
| Goods missing or damaged | Open a dispute while `FUNDED` or `DELIVERED`, before release |
| Dispute blocked | Follow README, [Mediator Decision-Making Guide](../README.md#️-mediator-decision-making-guide) |
| Possible loss of funds | Operators follow [incident response](./runbooks/incident-response.md) |

A trade has finished successfully when it is `COMPLETED` **and** the expected payout is visible on the ledger. Use the [reconciliation runbook](./runbooks/cooperative-financial-reconciliation.md) to check it.

## Privacy

Share only the trade ID, status, and transaction hash with support. Do not post evidence, driver details, contact details, or keys. Status is visible in [shared trade previews](../backend/src/routes/trade.preview.routes.ts), so share those links deliberately.

## For contributors

When changing a status, update the [Prisma enum](../backend/prisma/schema.prisma), event map, predecessor rules, admin transition table, clients, tests, and this page together.
