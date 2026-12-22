# Dispute response deadline

Issue: #683

When a response window is configured, the party who did not raise a dispute has
a fixed time to answer before mediators can rule.

1. `initiate_dispute` fixes the deadline: ledger time plus the window.
2. The other party calls `respond_to_dispute(trade_id, respondent, response_hash)`
   once, **strictly before** the deadline.
3. Mediators can rule as soon as there is a response, or from the deadline
   onwards without one. Until then `resolve_dispute` and `cast_dispute_vote` are
   rejected with `Dispute response window is still open`.

A missed deadline does not decide the dispute. It only means mediators may rule
without a response. `submit_evidence` stays available to both parties throughout.

## Configuration

The admin sets the window with `set_dispute_response_window(window_secs)`.

| Setting | Value |
| --- | --- |
| Default | `0`: no window, disputes resolve as they did before |
| Maximum | 2,592,000 (30 days) |

**The deadline is not enforced until an admin sets a window.** As with mediator
quorum, an upgrade alone does not change how trades resolve. Before enabling it,
make sure clients can submit responses.

Changing the window affects new disputes only. Disputes already open keep their
deadline, and disputes raised without a window never get one.

## Reading state

- `get_dispute_response_window()` returns the current setting in seconds.
- `get_dispute_response(trade_id)` returns the respondent, deadline and any
  response, or nothing if the dispute has no window.
- Events: `DSPRSP` when a response is submitted, `RSPWIN` when the window changes.

`response_hash` is an IPFS CID or digest, 1 to 256 bytes. The response itself
stays off-chain.
