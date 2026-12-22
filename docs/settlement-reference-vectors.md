# Settlement reference vectors

Issue: #690

Worked examples of how the contract splits money between the seller, the buyer and
the platform. The same numbers are in
[`settlement_reference_vectors.json`](../shared-test-fixtures/settlement_reference_vectors.json).
`contracts/amana_escrow/tests/reference_vector_tests.rs` runs each one through a real
trade and checks the balances.

These are fixed examples. `money_math_corpus.json` is the larger generated set used to
compare the Rust and TypeScript maths.

## Rules

All amounts are whole numbers in the token's smallest unit, and every division rounds
down. 10,000 basis points (bps) is 100%.

**Release:** `fee = amount × fee_bps / 10,000`. The seller gets the rest.

**Dispute:**

1. `buyer_refund = amount × (10,000 − seller_gets_bps) × seller_loss_bps / 100,000,000`
2. `fee = (amount − buyer_refund) × fee_bps / 10,000`
3. The seller gets what is left.

The mediator's `seller_gets_bps` sets the size of the loss, and the agreed loss ratio
decides how much of it the seller bears. So with a 50/50 ratio, `seller_gets_bps` of
5,000 refunds the buyer 25%, not 50%.

Rounding always favours the seller over the buyer refund and the fee. The three
amounts always add up to the original amount.

## Release

| Amount | Fee bps | Fee | Seller gets |
|---:|---:|---:|---:|
| 1 | 100 | 0 | 1 |
| 99 | 100 | 0 | 99 |
| 100 | 100 | 1 | 99 |
| 10,000 | 100 | 100 | 9,900 |
| 10,001 | 100 | 100 | 9,901 |
| 999,999 | 1 | 99 | 999,900 |
| 10,000 | 500 | 500 | 9,500 |
| 12,345,678 | 175 | 216,049 | 12,129,629 |
| 1,000,000,000,000 | 250 | 25,000,000,000 | 975,000,000,000 |

## Dispute

| Amount | `seller_gets_bps` | Seller loss bps | Fee bps | Buyer refund | Fee | Seller gets |
|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 10,000 | 5,000 | 100 | 0 | 100 | 9,900 |
| 10,000 | 0 | 5,000 | 100 | 5,000 | 50 | 4,950 |
| 10,000 | 0 | 10,000 | 100 | 10,000 | 0 | 0 |
| 10,000 | 0 | 0 | 100 | 0 | 100 | 9,900 |
| 10,000 | 7,000 | 10,000 | 100 | 3,000 | 70 | 6,930 |
| 10,000 | 5,000 | 5,000 | 100 | 2,500 | 75 | 7,425 |
| 10,001 | 3,333 | 3,333 | 100 | 2,222 | 77 | 7,702 |
| 1 | 0 | 5,000 | 500 | 0 | 0 | 1 |
| 12,345,678 | 6,250 | 2,500 | 175 | 1,157,407 | 195,794 | 10,992,477 |
| 1,000,000,000,000 | 1 | 9,999 | 500 | 999,800,010,000 | 9,999,500 | 189,990,500 |

## Changing the vectors

A failing vector means the contract now pays different amounts. Change the expected
values only if that was intended, and update the JSON and this page together.
