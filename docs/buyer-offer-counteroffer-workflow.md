# Buyer offer and counteroffer workflow

How a buyer and seller agree terms and turn them into an escrow trade.

**Audience:** buyers, sellers, cooperative coordinators, and support staff.

**Prerequisites**

- Both parties have a wallet and have verified each other's public address
  through a trusted channel.
- For a cooperative, the approver is known. See the
  [cooperative role model](./cooperative-membership-role-model.md).

## Negotiation happens outside the platform

innov8 has **no offer or counteroffer feature**: no endpoint, status, or
notification. Parties negotiate in their own channel, and only the final terms
become a trade. Until the trade is funded, no money is committed.

## Terms to agree

| Term | Recorded in the trade? | Rule |
| --- | --- | --- |
| Seller address | Yes | Must differ from the buyer's |
| Total amount | Yes | Positive, at most 7 decimal places, within the pilot limit |
| Loss ratio | Yes | Buyer and seller basis points total 10,000; default 5,000 each |
| Payment stages | Only for staged trades | See the [multi-milestone guide](./multi-milestone-trade-lifecycle.md) |
| Delivery deadline | Contract `expires_at` only | The backend create endpoint does not accept one |
| Goods, quantity, quality, location | No | Keep a written record both parties accept |

## Workflow

1. **Offer.** The buyer sends all terms above, an offer number, and an expiry
   time for the offer.
2. **Respond.** The seller accepts, declines, or sends a counteroffer.
3. **Counteroffer.** Restate **all** terms under a new number. It replaces every
   earlier offer. Avoid replies such as "same but 5% more".
4. **Accept.** The accepting party repeats the offer number, amount, and loss
   ratio. Both keep a copy.
5. **Create.** The buyer submits the accepted terms with `POST /trades`:

   ```json
   {
     "sellerAddress": "<seller public address>",
     "amountUsdc": "1500.00",
     "buyerLossBps": 5000,
     "sellerLossBps": 5000
   }
   ```

   The signed-in wallet becomes the buyer. The response contains an unsigned
   transaction, and the trade is `PENDING_SIGNATURE` until it is signed and
   confirmed.
6. **Verify.** The seller compares the created trade with the accepted offer
   **before** the buyer funds it.
7. **Fund.** The buyer calls `POST /trades/:id/deposit` and signs. Goods should
   not ship until the trade is `FUNDED`.

For repeat business, `POST /trades/templates` saves seller, amount, and loss
ratio, and `POST /trades/from-template/:templateId` creates a trade from them.
A template is private to the buyer. It is not an offer, and the seller is not
notified.

## Changing terms after creation

Amount, parties, and loss ratio cannot be edited.

| Trade state | How to change terms |
| --- | --- |
| Offer only | Send a new counteroffer |
| Created, unfunded | Either party calls the contract's `cancel_trade`, then the buyer creates a new trade |
| Funded | **Both** parties call `cancel_trade`; the buyer is refunded, then a new trade is created |
| Funded, deadline only | Both authorize `extend_deadline`, within the [extension caps](./deadline-extension-caps.md) |
| Delivered or later | Terms are final |

Cancellation is a contract call; the backend has no cancel endpoint.

## Failure and escalation

| Situation | Action |
| --- | --- |
| Offer expires unanswered | Treat it as declined; send a new offer |
| `TRADE_AMOUNT_EXCEEDS_PILOT_CAP` | Reduce the amount. Operators set the limit with `PILOT_MAX_TRADE_AMOUNT_USDC` |
| Validation error on create | Correct the address, amount, or loss ratio and resubmit |
| Request timed out | Check `GET /trades` before retrying, to avoid a duplicate. Reuse the same `Idempotency-Key` when retrying |
| Trade does not match the offer | Do not fund it. Cancel and recreate |
| Disagreement after funding | Try mutual cancellation, or open a dispute while the trade is `FUNDED` |
| Pressure, threats, or suspected fraud | Stop, do not fund, and escalate via the [ownership map](../README.md#architecture-ownership-map) |

Mediators can enforce only the terms in the trade and the evidence supplied, so
keep the accepted offer.

## Privacy

- Negotiate in a private channel and share only what the trade needs.
- Never send recovery phrases or private keys.
- Trade addresses and amounts are public on-chain once created.
- When submitting an offer as dispute evidence, remove unrelated personal data.
