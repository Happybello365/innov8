# Mediator Conflict Declaration Procedure

**Audience:** mediators, the dispute operations lead, admins who manage the mediator registry, and contributors working on dispute code.

**Prerequisites:** you are registered as a mediator (`add_mediator`, see [`admin-operations.md`](./admin-operations.md)) and understand [`mediator-quorum.md`](./mediator-quorum.md). Dispute records live in the `Dispute` model in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) (`mediatorAddress` is set when a mediator claims a dispute and it moves to `UNDER_REVIEW`).

> **Enforcement note.** The contract's `require_mediator` only checks registry membership; it does **not** block a mediator who is the buyer, seller, or otherwise related to a trade. This procedure is therefore a mandatory operational control until an on-chain/back-end check is added.

## 1. What counts as a conflict

You must declare a conflict and recuse if any of these apply to the buyer or farmer on the disputed trade:

1. You (or a wallet you control) are a party to the trade.
2. Family, household, employment, or business relationship in the last 24 months.
3. A financial interest in the outcome (lending to, buying from, or selling to either party).
4. You previously mediated a dispute between the same parties and were challenged for bias.
5. Any other relationship a reasonable participant would see as affecting impartiality.

When in doubt, declare.

## 2. Procedure

1. **Check before claiming.** Before claiming a dispute, compare the buyer and seller addresses with your known relationships.
2. **Declare.** If a conflict exists, do not claim the dispute. If you already claimed it, stop work immediately and notify the dispute operations lead with: `trade_id`, the conflict category (1–5), and the date you became aware. Do not include personal details of the parties in the message.
3. **Reassign.** The lead unassigns you (clears `mediatorAddress`, status back to `OPEN`) and assigns a different mediator. Record the action in `AdminActionAudit`.
4. **Quorum disputes.** For trades where `requires_quorum` is true, a conflicted mediator must not call `cast_dispute_vote`. If you already voted, report it; the lead decides whether the vote set must be restarted.
5. **Log.** The lead keeps a conflict register entry: `trade_id`, mediator address, category, declared-at, reassigned-to. No party PII.

## 3. Success, failure and escalation

| Outcome | Handling |
|---|---|
| Conflict declared before claiming | Dispute assigned to another mediator; no further action. |
| Conflict declared after claiming, before resolution | Reassign; the new mediator reviews evidence from scratch. |
| Conflict discovered **after** `resolve_dispute` | On-chain resolution is final. Escalate to admins and the security owner in the README ownership map; consider `remove_mediator` and follow [`runbooks/incident-response.md`](./runbooks/incident-response.md). |
| Undeclared conflict found by audit | Treated as a policy breach; mediator suspended via `remove_mediator` pending review. |
| No unconflicted mediator available | Lead escalates to admins to register another mediator; dispute stays `OPEN`. |

## 4. Privacy

- Declarations name the conflict category, not the nature of a personal relationship.
- Raw driver PII from `DeliveryManifest` remains mediator-only; a recused mediator must not access it further.

## 5. Configuration

| Item | Where |
|---|---|
| Mediator registry | `add_mediator` / `remove_mediator` / `list_mediators` |
| Quorum threshold | `DEFAULT_QUORUM_VALUE_THRESHOLD` and quorum config (see [`mediator-quorum.md`](./mediator-quorum.md)) |
