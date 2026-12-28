# Farmer Delivery Confirmation Walkthrough

Closes #706.

## Audience

- **Farmers (sellers)** shipping goods under escrow.
- **Buyers** who confirm receipt.
- Support staff guiding pilot participants.

## Prerequisites

- A trade created via `POST /api/v1/trades` and funded by the buyer (`POST /api/v1/trades/:id/deposit`). The trade must be in `FUNDED` status.
- A Stellar wallet for each party that can sign transactions (for example, Freighter).
- Optional: a delivery manifest via `/api/v1/trades/:id/manifest`, recording driver and vehicle details. Driver name and ID are stored only as SHA-256 hashes.

## Status flow

`CREATED → FUNDED → DELIVERED → COMPLETED`

`DISPUTED` can branch off from `FUNDED` or `DELIVERED`.

## Walkthrough

1. **Farmer ships.** Check that the trade shows `FUNDED` before dispatching. Optionally attach the delivery manifest and photo or video evidence (`POST /api/v1/evidence/video`).
2. **Buyer receives the goods** and inspects them.
3. **Buyer confirms delivery.** The buyer calls `POST /api/v1/trades/:id/confirm`. The API returns `{ "unsignedXdr": "..." }`.
4. **Buyer signs and submits** the XDR with their wallet. After the transaction lands on-chain, the trade becomes `DELIVERED`.
5. **Release.** The buyer (or an admin) calls `POST /api/v1/trades/:id/release`, signs the returned XDR, and submits it. The trade becomes `COMPLETED`. To release in milestones, use `POST /api/v1/trades/:id/release/milestone` with `milestoneIndex`.
6. **Farmer checks the payout.** See [Settlement receipt interpretation](./settlement-receipt-interpretation.md).

## Common errors

These come from `trade.controller.ts`:

| Error | Cause | Fix |
| --- | --- | --- |
| 400 `Trade must be FUNDED to confirm delivery` | The deposit has not landed yet, or the trade has moved past `FUNDED` | Wait for funding, or check the current status |
| 403 `Only the buyer may confirm delivery` | The seller or a third party tried to confirm | The buyer must confirm |
| 400 `Trade must be DELIVERED to release funds` | Release was called before the confirmation landed | Confirm delivery first |
| 401 Unauthorized | No session or an expired session | Sign in again |
| 500 `TRADE_BUILD_FAILED` | Building the transaction failed | Retry. If it persists, ask an admin to use XDR diagnostics (`POST /api/admin/diagnostics/xdr`) |

## Escalation

- **The buyer won't confirm, or the goods were rejected.** Either party can open a dispute with `POST /api/v1/trades/:id/dispute`. See [Mediation response windows](./mediation-response-windows.md).
- **The trade is about to expire.** Request a deadline extension within the limits in [`deadline-extension-caps.md`](../deadline-extension-caps.md).

## Privacy

- Keep driver identity in the manifest. The backend hashes it, so do not paste it into notes or chat.
- Photos should show the goods, not people's faces or ID documents.
