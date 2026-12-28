# Milestone amendments

Issue: #691

After a trade with milestones is funded, the buyer and seller can agree a new split of
the **unpaid** milestones. Milestones already paid, and the total, cannot change.

1. Either party calls `propose_milestone_amendment(trade_id, proposer, milestones)` with
   the new unpaid amounts, in the order they will be paid.
2. The other party calls `accept_milestone_amendment(trade_id, caller, milestones)` with
   the same amounts, and the new split applies.

Either party can call `cancel_milestone_amendment(trade_id, caller)` to withdraw or
decline. `get_milestone_amendment(trade_id)` returns the open proposal.

## Rules

- The trade must be `Funded` or `Delivered`, and staged releases must be enabled.
- Each amount must be positive, and together they must equal the unpaid amount.
- There is one open proposal per trade. A new one replaces it.
- A proposal lapses if a milestone is paid before it is accepted.
- An admin or mediator cannot propose, accept or cancel.

Before funding, use `set_trade_tranches` as before.

## Events

`MSPROP` (proposed), `MSAMND` (accepted), `MSCNCL` (withdrawn or declined).
