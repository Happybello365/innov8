# Evidence Hash Verification Instructions

Closes #705.

## Audience

- Buyers, sellers, and mediators who need to confirm that a piece of dispute evidence has not changed since it was uploaded.
- Operators handling quarantine and re-verification.

## Prerequisites

- The evidence **CID** (the IPFS content identifier) and, when one was recorded, its **SHA-256** digest. Both are listed by `GET /api/v1/trades/:id/evidence`.
- `curl` and `sha256sum` (Linux) or `shasum -a 256` (macOS).
- An authenticated session. Evidence routes require `authMiddleware`, and only trade participants or admins can read them.

## How integrity is tracked

- Evidence is pinned to IPFS. The CID is derived from the content, so if the content changes, the CID changes.
- When an upload records a `sha256` digest, the re-verification worker compares it against the live content. The worker is `backend/src/jobs/workers/evidenceReverification.worker.ts` and runs every `EVIDENCE_REVERIFY_INTERVAL_MS`, which defaults to 6 hours.
- The worker returns one of these statuses:

| Status | Meaning | Action taken |
| --- | --- | --- |
| `ok` | Content is fetchable, valid, and the digest matches (if one was recorded) | none |
| `hash_mismatch` | The SHA-256 of the fetched content differs from the stored digest | quarantined |
| `invalid_content` | The content failed format validation | quarantined |
| `unresolvable` | The CID could not be fetched | quarantined |

- Trade audit history can be checked with `GET /api/v1/trades/:id/history/verify`. That check uses SHA-256 payload hashes and Ed25519 signatures.

## Verify a file yourself

```bash
# 1. List evidence for the trade
curl -s -H "Authorization: Bearer $TOKEN" \
  "$API/api/v1/trades/$TRADE_ID/evidence"

# 2. Download the content through the authenticated proxy
curl -s -H "Authorization: Bearer $TOKEN" \
  "$API/api/v1/evidence/$CID/stream" -o evidence.bin

# 3. Hash it and compare with the recorded sha256 (case-insensitive)
sha256sum evidence.bin
```

If the digests match, the file is the one that was uploaded. If no digest was recorded, the CID is still a content-address: fetch the file directly from a trusted IPFS gateway with the same CID and compare the bytes.

## Operator workflow

- List quarantined items: `GET /api/admin/evidence/quarantine`.
- Trigger a re-verification pass: `POST /api/admin/evidence/reverify`.
- Both endpoints need `ADMIN_ROUTES_ENABLED` and an admin session.

## Failure and escalation

- **Mismatch you reproduced locally.** Do not delete anything. Record the CID, both digests, and the time, and escalate to the mediator on the dispute. See [Mediation escalation](./mediation-response-windows.md#escalation).
- **`unresolvable`.** Check IPFS pinning health and credentials. See [`runbooks/ipfs-pinning-credential-rotation.md`](../runbooks/ipfs-pinning-credential-rotation.md).
- **Suspected tampering.** Open an incident using [`runbooks/incident-response.md`](../runbooks/incident-response.md).

## Privacy

- Only share digests and CIDs in tickets. Never attach the evidence file itself.
- Downloaded evidence may contain personal data. Delete local copies when you are done.
- Evidence metadata is kept according to `EVIDENCE_METADATA_RETENTION_DAYS`.
