# API Examples: Multi-Milestone Trades

How to set, read, and release a staged payment schedule on an escrow trade.

**Audience:** integrators and frontend/mobile contributors calling the innov8 API.
**Source of truth:** [`escrow.schedule.routes.ts`](../backend/src/routes/escrow.schedule.routes.ts),
[`escrow.release.routes.ts`](../backend/src/routes/escrow.release.routes.ts), and
[`payoutIntent.service.ts`](../backend/src/services/payoutIntent.service.ts).

## Prerequisites

- A running backend (see [backend.md](./backend.md)). Use testnet and test wallets only.
- An existing trade, and a JWT for one of its parties: `POST /auth/challenge` with
  `walletAddress`, sign the challenge, then `POST /auth/verify` with `walletAddress`
  and `signedChallenge`.
- `curl`. All paths below use the versioned lane described in [api-versioning.md](./api-versioning.md).

```bash
export API=http://localhost:4000/api/v1
export TRADE_ID=<trade-id>
export TOKEN=<jwt>   # keep out of shell history, logs, and issues
```

## Workflow

| Step | Call | Who | Trade status |
| --- | --- | --- | --- |
| 1. Set schedule | `POST /trades/:id/schedule` | Buyer or seller | `CREATED`, `FUNDED` |
| 2. Read schedule | `GET /trades/:id/schedule` | Any authenticated wallet | Any |
| 3. Build release | `POST /trades/:id/release/milestone` | Buyer or allowlisted mediator | `FUNDED`, `DELIVERED` |
| 4. Sign and submit | Wallet / Stellar network | Wallet that made call 3 | n/a |

### 1. Set the schedule

```bash
curl -X POST "$API/trades/$TRADE_ID/schedule" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"milestones":[
    {"milestoneIndex":0,"amountUsdc":"300.00","dueAt":"2027-01-10T00:00:00Z"},
    {"milestoneIndex":1,"amountUsdc":"700.00","dueAt":"2027-01-24T00:00:00Z"}
  ]}'
```

`201 Created`:

```json
{
  "tradeId": "<trade-id>",
  "milestoneCount": 2,
  "nextReleaseDate": "2027-01-10T00:00:00.000Z",
  "milestones": [
    { "milestoneIndex": 0, "amountUsdc": "300.00", "dueAt": "2027-01-10T00:00:00.000Z", "conditionHash": null, "released": false },
    { "milestoneIndex": 1, "amountUsdc": "700.00", "dueAt": "2027-01-24T00:00:00.000Z", "conditionHash": null, "released": false }
  ]
}
```

Rules: 1–100 milestones; `amountUsdc` is a **string** with up to 7 decimals;
`dueAt` is a UTC ISO 8601 timestamp; `conditionHash` is optional, up to 64 characters.

The endpoint does not do the following, so callers must:

- **Check the total.** Amounts are not compared with the trade amount.
- **Use unique indexes.** Duplicates violate a database constraint.
- **Treat a repeat POST as a replacement.** It deletes the old schedule first, and the
  writes are not in one transaction. After any error, read the schedule back. Do not
  replace a schedule once a milestone has been released: its release state is lost.

### 2. Read the schedule

```bash
curl "$API/trades/$TRADE_ID/schedule" -H "Authorization: Bearer $TOKEN"
```

Returns the same shape with `200`. A trade with no schedule returns
`milestoneCount: 0` and an empty array.

### 3. Build a release

```bash
curl -X POST "$API/trades/$TRADE_ID/release/milestone" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: $TRADE_ID-milestone-0" \
  -d '{"milestoneIndex":0}'
```

`200 OK`:

```json
{ "unsignedXdr": "<base64-xdr>", "idempotencyKey": "<key>" }
```

**No funds have moved yet.** Review and sign the XDR in the wallet, then submit it.
`released` becomes `true` only after the on-chain event is confirmed, so poll step 2
instead of assuming success. If `Idempotency-Key` is omitted, the server derives one.

## Failures

| Status | Meaning | Action |
| --- | --- | --- |
| `400` | Invalid body, wrong trade status, unknown index, or not due yet | Correct the request or wait |
| `401` | Missing or expired token | Authenticate again |
| `403` | Caller may not set or release | Use an authorized wallet |
| `404` | Trade or schedule not found | Check the ID; set a schedule |
| `409` | Already released, schedule complete, or release in progress | **Do not work around it.** Check `status` and `txHash` when present |
| `5xx` | Server or dependency failure | Read state before retrying; reuse the same idempotency key |

Never change the idempotency key to get past a `409`: that response prevents a double payout.

## Escalation

If a release stays in progress or the chain and API disagree, stop and contact the
maintainers with the trade ID, milestone index, idempotency key, and `txHash`.
Contested deliveries belong in the dispute flow. Report suspected vulnerabilities
privately through [SECURITY.md](../SECURITY.md).

## Privacy

- Never share JWTs, secret keys, or signed XDR.
- Do not put names, phone numbers, or locations in idempotency keys or `conditionHash`.
- Schedule reads are not limited to trade parties. Treat amounts and dates as visible
  to any authenticated wallet.

## Verify

```bash
cd backend && npx jest escrow.schedule.routes escrow.release.routes payout.idempotency
```
