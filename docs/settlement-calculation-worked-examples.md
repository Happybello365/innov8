# Settlement Calculation Worked Examples

**Audience:** contract and backend contributors, mediators, finance/ops reviewers, and pilot participants who want to check a payout by hand.

**Prerequisites:** familiarity with basis points (1 bps = 0.01%, `10_000` bps = 100%) and the escrow lifecycle in [`innov8_contract_overview.md`](./innov8_contract_overview.md). Invariants are catalogued in [`money-math-invariant-catalog.md`](./money-math-invariant-catalog.md).

All amounts are in token base units (i128). All divisions are **integer divisions that truncate toward zero**. Source: [`contracts/amana_escrow/src/lib.rs`](../contracts/amana_escrow/src/lib.rs) — `checked_fee_amount`, `checked_loss_amount`, `release_funds`, `settle_dispute`.

## 1. Formulas

### 1.1 Normal release (buyer confirmed delivery)

```
fee           = amount * fee_bps / 10_000
seller_amount = amount - fee
```

### 1.2 Dispute resolution (`resolve_dispute` / quorum vote)

Inputs: `total = trade.amount`, mediator's `seller_gets_bps`, the trade's `seller_loss_bps`, and the platform `fee_bps`.

```
loss_bps           = 10_000 - seller_gets_bps
seller_loss_amount = total * loss_bps * seller_loss_bps / (10_000 * 10_000)
seller_raw         = total - seller_loss_amount
buyer_refund       = total - seller_raw
fee                = seller_raw * fee_bps / 10_000
seller_net         = seller_raw - fee
```

Conservation invariant enforced on-chain: `seller_net + buyer_refund + fee == total`.

The fee is only charged on the seller's portion; the buyer refund is never fee-bearing. `fee_bps` is bounded by `MIN_FEE_BPS = 1` and `MAX_FEE_BPS = 500` when changed via `update_fee_bps`.

## 2. Worked examples

| # | Scenario | total | fee_bps | seller_gets_bps | seller_loss_bps | seller_loss_amount | seller_raw | fee | **seller_net** | **buyer_refund** |
|---|---|---|---|---|---|---|---|---|---|---|
| A | Normal release | 10_000 | 100 | — | — | — | — | 100 | **9_900** | **0** |
| B | Dispute, seller wins fully | 10_000 | 100 | 10_000 | 5_000 | 0 | 10_000 | 100 | **9_900** | **0** |
| C | Dispute, 70% to seller, seller bears all loss | 10_000 | 100 | 7_000 | 10_000 | 3_000 | 7_000 | 70 | **6_930** | **3_000** |
| D | Dispute, 70% to seller, 50/50 loss sharing | 10_000 | 100 | 7_000 | 5_000 | 1_500 | 8_500 | 85 | **8_415** | **1_500** |
| E | Dispute, 0% to seller, 50/50 loss sharing | 10_000 | 100 | 0 | 5_000 | 5_000 | 5_000 | 50 | **4_950** | **5_000** |
| F | Rounding case | 333 | 100 | 3_333 | 5_000 | 111 | 222 | 2 | **220** | **111** |

### Example D step by step

```
loss_bps           = 10_000 - 7_000                       = 3_000
seller_loss_amount = 10_000 * 3_000 * 5_000 / 100_000_000  = 1_500
seller_raw         = 10_000 - 1_500                        = 8_500
buyer_refund       = 10_000 - 8_500                        = 1_500
fee                = 8_500 * 100 / 10_000                  = 85
seller_net         = 8_500 - 85                            = 8_415
check: 8_415 + 1_500 + 85 = 10_000 ✓
```

**Why E is not a full refund:** `seller_gets_bps` describes the *loss* the mediator assigns, and that loss is then split according to the trade's agreed `seller_loss_bps`. With 50/50 sharing the buyer still bears half of the loss. Mediators who intend a full refund on a 50/50 trade should use the cancellation/refund path instead (see [`buyer-farmer-cancellation-policy.md`](./buyer-farmer-cancellation-policy.md)).

### Example F (rounding)

`333 * 6_667 * 5_000 / 100_000_000 = 111.0055…` truncates to `111`; `222 * 100 / 10_000 = 2.22` truncates to `2`. Truncation always favours the party that is *subtracted from* the remainder, and the conservation invariant still holds (`220 + 111 + 2 = 333`).

## 3. Failure modes

| Condition | Result |
|---|---|
| `seller_gets_bps > 10_000` | Reverts: `seller_gets_bps must be <= 10_000`. |
| Trade not in `Disputed` | Reverts: `Trade must be in Disputed status`. |
| High-value trade (`requires_quorum`) resolved directly | Reverts; use `cast_dispute_vote` (see [`mediator-quorum.md`](./mediator-quorum.md)). |
| Multiplication overflow | Reverts: `fee calculation overflow` / `loss calculation overflow`. |

If an off-chain report disagrees with an on-chain `DisputeResolvedEvent` / `FundsReleasedEvent`, the chain is authoritative; escalate to the contract owner listed in the README ownership map.

## 4. Privacy

Payout figures are public on-chain. Do not attach personal data (names, phone numbers) when sharing worked calculations in issues or support tickets; reference the `trade_id` only.
