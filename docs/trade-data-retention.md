# Data Retention Schedule: Trade Records

What trade data innov8 keeps, for how long, and how it is removed.

**Audience:** operators, administrators handling privacy requests, and backend contributors.
**Prerequisites:** access to the backend configuration; an admin JWT for erasure requests.

This describes **current code behaviour**. It is not legal advice; operators must
confirm that these periods meet their own legal obligations.

## Schedule

| Record | Period | What happens afterwards |
| --- | --- | --- |
| Trade, dispute, milestone, and payout intent rows | No automatic expiry | Kept until erased; see the erasure notes below |
| Manifest driver details | `MANIFEST_PII_RETENTION_DAYS`, default 30 | Raw driver details are **redacted in the seller's API view**; the row is not deleted. Buyers always get masked driver details, but still see vehicle and route after expiry |
| Evidence metadata (CID, filename) | `EVIDENCE_METADATA_RETENTION_DAYS`, default 90 | **Redacted in API responses**; the row is not deleted |
| Evidence files on IPFS | No automatic expiry | Not unpinned by the retention window; other nodes may hold copies |
| Webhook delivery attempts | `WEBHOOK_DELIVERY_RETENTION_DAYS`, default 30 | Purge worker exists but **is not started** by `backend/src/index.ts`, so nothing is purged today |
| RDS backups | 7 days (dev), 30 days (staging) in Terraform | Expire automatically |
| Stellar ledger data | Permanent | Cannot be changed or erased |

Sources: [`env.ts`](../backend/src/config/env.ts),
[`manifest.service.ts`](../backend/src/services/manifest.service.ts),
[`evidence.service.ts`](../backend/src/services/evidence.service.ts),
[`webhookPurge.worker.ts`](../backend/src/jobs/workers/webhookPurge.worker.ts), and
[`infra/terraform/environments`](../infra/terraform/environments/).

Windows run from each record's creation time, not from trade completion. A long
trade or dispute can therefore outlast its evidence window.

## Change a retention period

1. Agree the new period with the data owner and record the reason.
2. Set the variable (see [env-reference.md](./env-reference.md)) as a positive whole
   number of days and restart the backend:

   ```dotenv
   MANIFEST_PII_RETENTION_DAYS=30
   EVIDENCE_METADATA_RETENTION_DAYS=90
   ```

3. In staging, read a record on each side of the cutoff and check `retentionExpired`.
4. Update this schedule in the same PR.

Because rows are redacted on read, raising a period can make old data **visible
again**. Review that effect before increasing one.

## Handle an erasure request

1. Verify that the requester controls the wallet.
2. Check for active trades, open disputes, unresolved payouts, and legal holds.
   **The erase endpoint does not check these.** Stop if any exist.
3. Export first if required: `GET /admin/privacy/users/:walletAddress/export`.
4. Erase: `DELETE /admin/privacy/users/:walletAddress`.
5. Confirm the response has `"erased": true`, then record the date and outcome
   without copying the erased data.

Both routes require an administrator; see
[`privacy.routes.ts`](../backend/src/routes/privacy.routes.ts). Erasure runs in one
database transaction and **deletes every trade where the wallet is buyer or seller**,
which also removes the counterparty's copy. It does not remove payout intents, IPFS
files, existing backups, or ledger data. Tell the requester about these limits.

## Failures and escalation

| Situation | Action |
| --- | --- |
| Erasure returns `404` | Check the wallet address; do not guess alternatives |
| Erasure fails | The transaction rolls back; keep the request ID and investigate before retrying |
| Expired data is still visible | Treat as a possible exposure; report through [SECURITY.md](../SECURITY.md) |
| Backup restored | Reapply erasures completed after the backup was taken |
| Legal hold or conflicting duties | Pause deletion and escalate to the data owner or counsel |

## Privacy

- Store exports encrypted, limit access, and delete them once delivered.
- Never paste exports, driver details, or evidence links into issues or chat.
- Keep personal data off-chain: ledger data cannot be erased.
- See [pii-encryption.md](./pii-encryption.md) for encryption at rest.

## Verify

```bash
cd backend && npx jest manifest.service evidence.service auditTrail.service webhookPurge.worker
```
