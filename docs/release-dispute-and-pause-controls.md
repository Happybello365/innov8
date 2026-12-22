# Release, dispute and pause controls

How four escrow contract features behave. All of them are in
`contracts/amana_escrow/src/lib.rs`, and none needs configuration.

## Accept delivery and release funds in one step (#692)

`accept_and_release(trade_id)` lets the buyer confirm delivery and pay the seller
in a single transaction. If any part fails, nothing changes.

- Only the buyer can call it, and only while the trade is `Funded`.
- It is blocked while the contract is paused.
- It publishes the same `DeliveryConfirmedEvent` and `FundsReleasedEvent` as the
  two separate calls.
- On a trade with milestones it pays **only the first one**. The trade stays
  `Delivered`; use `release_tranche` for the rest.

`confirm_delivery` and `release_funds` still work as before.

## Withdrawing and reopening a dispute (#693)

| Situation | Can it be opened again? |
| --- | --- |
| The dispute was settled | Never. The money has already been paid out. |
| The dispute was withdrawn | Once per trade, within 7 days of the withdrawal, by either party |
| It was withdrawn, but this party has never opened a dispute | Yes, with no time limit |

The last row stops one party from opening and withdrawing disputes to use up the
other party's right to one.

- `withdraw_dispute(trade_id, caller)` returns the trade to `Funded`. Only the party
  who opened the dispute can call it, and not after a mediator has voted or ruled.
  No funds move, and the trade deadline does not change.
- To reopen, call `initiate_dispute` again. The trade must still be `Funded`.
- `can_reopen_dispute(trade_id, party)` says whether reopening is allowed now.
- `get_dispute_withdrawal(trade_id)` returns the history the decision is based on.

The window is `DISPUTE_REOPEN_WINDOW_SECS`. Changing it needs a contract upgrade.

## Splitting unpaid milestones (#694)

When a trade with milestones ends early, the buyer and seller can agree how to
divide what has not been paid yet.

1. Either party calls `propose_refund_split(trade_id, proposer, buyer_refund)`.
   `buyer_refund` is the amount returned to the buyer, from 0 up to the unpaid amount.
2. The **other** party calls `accept_refund_split(trade_id, caller, buyer_refund)`,
   repeating the amount they agreed to. If it differs from the proposal, the call fails.
3. The buyer receives `buyer_refund`. The seller receives the rest, less the platform
   fee. The trade becomes `Completed`.

Example: a trade of 1,000 has a paid milestone of 300, and the platform fee is 1%.
A refund of 200 gives the buyer 200, the seller 495, and the platform 5. Those add up
to the 700 that was unpaid.

- Milestones that were already paid are not affected.
- The trade must be `Funded` or `Delivered`. A disputed trade is settled by its mediator.
- A new proposal replaces the open one. Either party can remove it with
  `cancel_refund_split`, and `get_refund_split` returns it.
- A proposal can no longer be accepted if the unpaid amount changes, for example
  because a milestone was paid. Propose again.

## Pause events (#695)

| Event | Topic | Published when | Fields |
| --- | --- | --- | --- |
| `ContractPausedEvent` | `CTPAUS` | A guardian pauses the contract | `guardian`, `reason`, `paused_at` |
| `ContractUnpausedEvent` | `CTUNPS` | A guardian ends the pause | `guardian`, `unpaused_at` |
| `AssetPauseChangedEvent` | `ASTPAU` | One asset is paused or unpaused | `asset`, `guardian`, `paused`, `changed_at` |

Every event also has `schema_version`.

- Pausing a contract that is already paused replaces the recorded reason, so it
  publishes again. Other calls that change nothing publish nothing.
- `reason` is public. Do not put sensitive details of an incident in it.
- The backend does not react to these events yet, so users are not notified
  automatically. An indexer can subscribe to the topics above.

## Compatibility

New records use a separate `TradeAuxKey` enum, so existing `DataKey` entries keep their
layout and no migration is needed. Trades created before the upgrade can use all of
these features. The new events are additions; existing ones are unchanged.
