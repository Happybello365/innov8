# Trade cancellation refunds

Issue: #682

A cancellation returns what the trade still holds in escrow, always to the
buyer. No platform fee is charged on a refund.

| Status | Who can cancel | Refund |
| --- | --- | --- |
| `Created` | Buyer, seller or admin (`cancel_trade`); buyer (`cancel_by_buyer`) | Any pending path payment, in the source token |
| `Funded` | Buyer **and** seller, or admin alone (`cancel_trade`) | Remaining escrow |
| `Funded` | Seller alone (`refund`) | Remaining escrow |
| `Funded`, past expiry | Buyer or seller (`claim_expiry_refund`) | Remaining escrow |
| `Delivered` | Seller alone (`refund`) | Remaining escrow |
| `Disputed`, `Completed`, `Cancelled` | Nobody | None |

**Remaining escrow** is the trade amount, less admin clawbacks and staged-release
tranches already paid out. For example, a 10,000 trade that has released a 4,000
tranche refunds 6,000. `TradeCancelledEvent.refund_amount` carries the amount
actually refunded.

**Repeated requests** from one party do not count as the other party's consent,
and a cancelled trade cannot be refunded again.

**Pending path payments:** source tokens held by `deposit_with_path` are returned
when the trade is cancelled before `finalize_path_payment`. `refund_amount` stays
0 because it is in the settlement token; the return is recorded in the trade
history as `path_payment_refunded`. Operators should check that the trade is
still `Created` before delivering converted cNGN to the contract.
