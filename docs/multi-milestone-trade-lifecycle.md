# Multi-milestone trade lifecycle guide

How a trade that pays the seller in stages moves from agreement to completion.

**Audience:** pilot coordinators, buyers, sellers, contract admins, and
contributors working on staged settlement.

**Prerequisites**

- Buyer and seller wallets set up per the
  [Stellar testnet pilot wallet guide](../backend/docs/stellar-testnet-pilot-wallet.md).
- An agreed total, stage amounts, and loss ratio. See the
  [offer and counteroffer workflow](./buyer-offer-counteroffer-workflow.md).
- Staged release enabled on the contract by the admin
  (`set_staged_release_enabled(true)`). It is off by default; check with
  `is_staged_release_enabled()`.

The design is recorded in
[ADR-006](./adr/ADR-006-staged-releases-tranche-model.md).

## Tranches and schedule milestones are different things

| | Contract tranches | Backend release schedule |
| --- | --- | --- |
| Holds | Ordered amounts and a `released` flag | Index, amount, due date, optional condition hash |
| Set by | Buyer (admin may also replace them) | Buyer or seller |
| Set through | `create_staged_trade`, `set_trade_tranches` | `POST /trades/:id/schedule` |
| Editable while | `Created` | `CREATED` or `FUNDED` |
| Moves funds | Yes; this is authoritative | No; planning data |

The two are not synchronized. Enter the same amounts in the same order in both,
and compare `get_trade_tranches(trade_id)` with `GET /trades/:id/schedule`
before funding. The backend does not check that milestone amounts add up to the
trade amount; the contract does check its tranches.

## Workflow

| Step | Who | Contract call | Resulting status |
| --- | --- | --- | --- |
| 1. Create with tranches | Buyer | `create_staged_trade` | `Created` |
| 2. Correct tranches if needed | Buyer | `set_trade_tranches` | `Created` |
| 3. Fund the full amount | Buyer | `deposit` | `Funded` |
| 4. Record the driver manifest | Seller | `submit_manifest` | `Funded` |
| 5. Confirm delivery | Buyer | `confirm_delivery` | `Delivered` |
| 6. Release the next tranche | Buyer or admin | `release_tranche` | `Delivered` |
| 7. Release the last tranche | Buyer or admin | `release_tranche` | `Completed` |

Rules the contract enforces:

- Every tranche is positive and they sum exactly to the trade amount.
- Tranches release strictly in order. The caller cannot choose an index.
- `release_funds` on a staged trade also releases **only the next tranche**.
- No tranche can be released before delivery is confirmed, so stages model
  post-delivery checks (for example inspection), not pre-delivery advances.
- Due dates are not known to the contract and do not trigger payment.

### Worked example

A 10,000 trade with a 1% fee (100 bps) and tranches of 5,000 and 5,000:

| Release | Tranche | Fee | Seller receives | Status after |
| --- | --- | --- | --- | --- |
| 1 | 5,000 | 50 | 4,950 | `Delivered` |
| 2 | 5,000 | 50 | 4,950 | `Completed` |

The fee is computed per tranche, so rounding also happens per tranche.
`get_stream_accounting(trade_id)` returns the original, claimed, and clawed-back
amounts at any point.

## Failure and recovery

| Situation | What happens | What to do |
| --- | --- | --- |
| Feature disabled | `staged release feature is disabled` | Ask the admin to enable it |
| Amounts do not add up | `tranches must sum exactly to trade amount` | Correct and resubmit; nothing was stored |
| Tranches wrong after funding | Cannot be edited | Both parties call `cancel_trade` to refund, then recreate |
| Release before delivery | `Trade must be delivered` | Confirm delivery first |
| Release outcome unknown | The transaction may have succeeded | Read `get_trade_tranches` **before** retrying; a retry releases the next tranche |
| Contract paused | Release is rejected | Wait for the guardian to unpause |
| Trade record cannot be read after an upgrade | It may use the old layout | Admin follows [trade storage migration](../contracts/amana_escrow/docs/trade-storage-migration.md) |

### Disputes and refunds

- A dispute can be opened on-chain only while the trade is `Funded`. **After
  `confirm_delivery` it is no longer available**, so inspect the goods before
  confirming. If a later stage is contested, stop releasing and escalate.
- **Do not call the seller `refund` once any tranche has been released.** It
  refunds the full original amount and does not subtract released tranches.
  Escalate to the contracts lead instead.

Escalate using the [ownership map](../README.md#architecture-ownership-map) and the mediator guidance in
the [README](../README.md). Send the trade ID, status, and tranche index only.

## Current backend limitations

- `POST /trades/:id/release/milestone` builds a call to `release_milestone`,
  which the contract does not expose. Use the contract's `release_tranche`.
- Nothing in the backend currently sets a milestone's `releasedAt`, so the
  schedule's `released` flag is not evidence of payment. Use
  `get_trade_tranches`.
- `POST /trades/:id/schedule` replaces the whole schedule each time.

## Privacy

- On-chain amounts, addresses, and history are public and permanent.
- `GET /trades/:id/schedule` is available to any signed-in user who knows the
  trade ID, not only the parties. Keep sensitive terms out of schedules.
- Use `conditionHash` for a hash of an agreed condition, never its text.
- Do not put driver, member, or contact details in tickets or logs.

## Verification

```bash
cd contracts/amana_escrow
cargo test staged_release_tests
```
