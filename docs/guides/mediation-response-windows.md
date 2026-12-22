# Mediation Response Windows and Escalation Guide

Closes #704.

## Audience

- **Buyers and sellers (farmers)** who have opened or received a dispute.
- **Mediators** reviewing disputes.
- **Operators/on-call** who handle disputes that stall.

## Prerequisites

- An authenticated wallet session (all dispute routes use `authMiddleware`).
- A trade in `FUNDED` or `DELIVERED` state. Disputes are opened against those states.
- Mediators: a wallet registered as a mediator on the escrow contract. For quorum disputes, see [`docs/mediator-quorum.md`](../mediator-quorum.md).

## Dispute lifecycle

Dispute status values come from `DisputeStatus` in `backend/prisma/schema.prisma`. The transition map is in `backend/src/services/disputeTransitions.ts`:

| From | Allowed next states |
| --- | --- |
| `OPEN` | `UNDER_REVIEW`, `CLOSED` |
| `UNDER_REVIEW` | `RESOLVED`, `CLOSED` |
| `RESOLVED` | terminal |
| `CLOSED` | terminal |

Transitions only move forward and use optimistic concurrency. If two mediators update the same dispute at once, one of them gets a "Dispute status changed concurrently; retry the transition" error and must reload before retrying.

## Workflow

1. **Open.** The buyer or seller calls `POST /api/v1/trades/:id/dispute` with a reason. The route is rate-limited (`disputeLimiter`) and idempotent, so send an `Idempotency-Key` header and reuse the same key on retries. The trade moves to `DISPUTED` and the dispute starts in `OPEN`.
2. **Submit evidence.** Both parties attach evidence; see [Evidence hash verification](./evidence-hash-verification.md).
3. **Triage.** A mediator moves the dispute `OPEN → UNDER_REVIEW`, or `OPEN → CLOSED` if it is invalid or a duplicate.
4. **Decide.** The mediator resolves on-chain. The contract emits `DisputeResolvedEvent` (`DISRES`) with `seller_payout` and `buyer_refund`, and the backend records `RESOLVED`.
5. **Settle.** Funds move according to the resolution; see [Settlement receipt interpretation](./settlement-receipt-interpretation.md).

## Response windows

| Stage | Window | Source |
| --- | --- | --- |
| Quorum voting | 7 days from the **first vote** before the fallback unlocks | `vote_window_secs`, [`mediator-quorum.md`](../mediator-quorum.md) |
| Trade deadline extensions | up to 3 extensions, 30 days total by default | [`deadline-extension-caps.md`](../deadline-extension-caps.md) |
| `OPEN → UNDER_REVIEW` (triage) | Operating target: 2 business days | Policy, not enforced in code |
| Counter-party evidence reply | Operating target: 3 business days after review starts | Policy, not enforced in code |
| `UNDER_REVIEW → RESOLVED` (single mediator) | Operating target: 7 days | Policy, not enforced in code |

The "operating target" rows are service-level expectations for the pilot. Nothing in the code enforces them, and you should not treat them as contract guarantees.

## Escalation

Escalate when a window is missed or a dispute cannot progress:

1. **Missed triage window.** The party contacts pilot support and gives the trade ID. Support pings the assigned mediator pool.
2. **Missed decision window.** The dispute goes to a second mediator, or to quorum if one is configured.
3. **Quorum stalled past `vote_window_secs`.** The deadline fallback applies as described in [`mediator-quorum.md`](../mediator-quorum.md).
4. **Suspected fraud, tampered evidence, or funds at risk.** Follow [`runbooks/incident-response.md`](../runbooks/incident-response.md). If an emergency clawback is needed, use [`runbooks/emergency-clawback.md`](../runbooks/emergency-clawback.md).

## Success and failure signals

- **Success:** the dispute reaches `RESOLVED` or `CLOSED`, and for `RESOLVED` a matching `DISRES` event exists on-chain.
- **Failure:**
  - a 409/concurrency error: reload and retry;
  - a 429 from `disputeLimiter`: back off;
  - a trade that is not in a disputable state: check the trade status first.

## Privacy

- Dispute reasons are stored as hashes on-chain (`reasonHash` in `trade.service.ts`). Never put personal data in on-chain fields.
- Escalation messages should include only the trade ID and dispute ID. Do not copy evidence contents or contact details into tickets or chat.
