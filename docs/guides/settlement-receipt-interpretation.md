# Settlement Receipt Interpretation Guide

Closes #707.

## Audience

- Farmers and buyers reading the result of a completed or resolved trade.
- Support and finance staff reconciling payouts.

## Prerequisites

- The trade ID.
- Access to the trade preview (`GET /api/v1/trades/:id/preview`), which also works for completed trades. Alternatively, use the trade history at `GET /api/v1/trades/:id/history`.
- Optional: a Stellar explorer, to look up the settlement transaction.

## Where the receipt comes from

Settlement figures come from on-chain events emitted by `contracts/amana_escrow`. The event schema is in `schemas/events/amana_escrow.events.json`.

| Event (topic) | When | Fields |
| --- | --- | --- |
| `FundsReleasedEvent` (`RELSD`) | Normal release after delivery | `trade_id`, `seller_amount`, `fee_amount` |
| `DisputeResolvedEvent` (`DISRES`) | A mediator resolved a dispute | `trade_id`, `seller_payout`, `buyer_refund`, `mediator` |
| `DisputeQuorumResolvedEvent` (`DQURES`) | A quorum dispute decided | `seller_gets_bps`, `outcome` (quorum or fallback), `winning_weight`, `total_weight`, `vote_count` |

## Reading the numbers

- Amounts are integers in the token's smallest unit. USDC on Stellar uses 7 decimals, so `10_000_000` means 1 USDC.
- `*_bps` values are basis points: `10_000` = 100%.
- The platform fee is between 1 and 500 bps (0.01%–5%) and applies to the **seller's share**.

Worked example from the contract docs. Inputs: total 10,000, seller gets 7,000 bps, fee 100 bps.

```
seller_raw   = 10_000 * 7_000 / 10_000 = 7_000
fee          =  7_000 *   100 / 10_000 =    70
seller_net   =  7_000 -    70          = 6_930
buyer_refund = 10_000 -  7_000         = 3_000
```

The receipt should reconcile as **seller_net + fee + buyer_refund = total**. Calculations use integer (floor) division; the full rules are in [`money-math-invariant-catalog.md`](../money-math-invariant-catalog.md).

## Checklist

1. Trade status is `COMPLETED`, or the dispute is `RESOLVED`.
2. One settlement event exists for the trade ID.
3. The amounts add up as shown above.
4. The farmer's wallet received `seller_amount` or `seller_net`.

## When something doesn't match

- **Amounts don't reconcile, or no event exists.** Open a support ticket with the trade ID and transaction hash. Operators follow [`runbooks/incident-response.md`](../runbooks/incident-response.md).
- **Payout retried twice.** Payout intents are idempotent, and a duplicate raises `DuplicatePayoutError` (`payoutIntent.service.ts`). A second debit is never expected.

## Privacy

- Receipts contain wallet addresses and amounts. Share them only with the trade parties or authorized staff.
- Redact addresses in public reports.
