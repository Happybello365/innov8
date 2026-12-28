# Mediator decision reasons and conflict declarations

Issues: #684, #685

Two controls make mediator rulings accountable. Both are **off by default**; an
admin turns them on with
`set_dispute_policy(require_reason, require_declaration)`. The setting applies to
open disputes as soon as it changes. Votes already cast still count.

## Decision reasons (#684)

`resolve_dispute_with_reason(trade_id, mediator, seller_gets_bps, reason_hash)`
settles exactly like `resolve_dispute` and stores the mediator's reason with the
ruling. `reason_hash` is an IPFS CID or digest, 1 to 256 bytes; the text stays
off-chain. Do not put personal data behind a public CID.

- Read it with `get_decision_reason(trade_id)`. It cannot be changed.
- When reasons are required, `resolve_dispute` is rejected.
- Quorum votes already require a rationale, so they are not affected. Read those
  with `get_dispute_votes`.

## Conflict declarations (#685)

`declare_conflict(trade_id, mediator, has_conflict)` records a mediator's signed
statement for one open dispute.

| Declaration | Effect |
| --- | --- |
| Conflict | The mediator cannot vote or rule on that dispute, even when declarations are optional |
| No conflict | The mediator may vote or rule |
| None | Rejected when declarations are required, otherwise allowed |

- "No conflict" can later be changed to a conflict, never the reverse.
- A mediator who is a trade party, or an approved member of one, can only declare
  a conflict.
- A mediator who has voted can no longer declare.
- A conflicted mediator can still trigger `resolve_dispute_by_fallback`. It only
  applies votes already cast, and either trade party can do the same.

If every mediator has a conflict, an admin must add another with `add_mediator`.

## Before turning these on

Clients must support the new calls first. The mediator panel currently calls
`resolve_dispute`, which stops working once either requirement applies to it.

## Events

`MEDRSN` (reason recorded), `CNFDCL` (declaration made), `DSPPOL` (settings changed).
