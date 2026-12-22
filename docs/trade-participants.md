# Trade participants and cooperative members

Issues: #686, #687

## Cooperative member wallets (#686)

A cooperative trades with one wallet. It can approve other wallets to submit
records for it with `set_cooperative_member(cooperative, member, approved)`. Only
the cooperative's own wallet can approve or remove members, and removal takes
effect immediately.

| Action | Cooperative wallet | Member wallet |
| --- | --- | --- |
| Submit the delivery manifest (seller side) | Yes | Yes |
| Submit dispute evidence | Yes | Yes |
| Submit video proof | Yes | No |
| Create, fund, confirm, release, refund, cancel, dispute | Yes | No |

- Members' submissions are recorded under the cooperative's address. The trade
  history also names the member wallet.
- Members share the cooperative's evidence limit.
- Approval covers all of the cooperative's trades, not one trade.
- A wallet approved by both sides of a trade cannot act for either.

## Changing a participant (#687)

`replace_participant(trade_id, current, replacement)` replaces the buyer or seller
of a trade that has not been funded. The buyer, the seller and the replacement
must all sign.

Participants are frozen from the moment funds are held: once the trade leaves
`Created`, or while a path payment is pending. Settlement always pays the
addresses stored on the trade.

**The backend does not process this event yet**, so its copy of the trade keeps
the old address. Do not offer this in clients until it does.

## Events

`COOPMB` (member approved or removed), `PTCHG` (participant replaced).
