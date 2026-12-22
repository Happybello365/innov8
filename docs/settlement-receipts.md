# Settlement receipts

Issue: #688

When a funded trade ends, the contract publishes one `SettlementReceipt` event (topic
`SETRCP`) showing where all the money went. It comes just before the event for the
specific action. Existing events have not changed.

| Field | Meaning |
|---|---|
| `trade_id`, `token`, `settled_at` | The trade, its token, and the ledger time |
| `outcome` | How the trade ended; see below |
| `seller_amount` | Paid to the seller after fees |
| `buyer_refund` | Returned to the buyer |
| `fee_amount` | Platform fee |
| `clawed_back` | Removed by admin clawbacks over the life of the trade |
| `total_amount` | The sum of the four amounts above |
| `schema_version` | Event schema version |

Amounts are in the token's smallest unit.

| Outcome | When |
|---|---|
| `Released` | Funds released, or the last milestone paid |
| `DisputeResolved` | A mediator or quorum decided the split |
| `Cancelled` | Cancelled after funding, or refunded by the seller |
| `Expired` | Refunded after the deadline |
| `ClawedBack` | An admin clawback removed everything that was left |

- A trade cancelled before funding has no receipt, because no money was held.
- With milestones, there is one receipt at the end. It includes every earlier payment.
- For milestones paid before this contract version, fees were not recorded. The receipt
  estimates them at the current fee rate.
- The backend does not process this event yet.
