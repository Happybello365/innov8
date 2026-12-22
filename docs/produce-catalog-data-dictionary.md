# Produce Catalog Data Dictionary

**Audience:** backend and frontend contributors, data/analytics reviewers, and pilot operators who need to know what a "produce listing" is made of and where each field lives.

**Prerequisites:** read [`data-model-relationships.md`](./data-model-relationships.md) and [`ADR-003`](./adr/ADR-003-offchain-vs-onchain-data-partitioning.md). The source of truth for every off-chain field below is [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma); the on-chain source of truth is [`contracts/amana_escrow/src/lib.rs`](../contracts/amana_escrow/src/lib.rs).

> **Scope note.** innov8 does not (yet) have a dedicated `Product`/`Catalog` table. The produce catalog is the set of models that together describe *what is being sold, for how much, by whom, and how it is shipped*: `TradeTemplate` (reusable listing terms), `Trade` (a concrete order), and `DeliveryManifest` (logistics). If a dedicated catalog table is added, extend this document in the same PR.

## 1. Workflow

1. A buyer saves reusable terms for a recurring produce order as a **`TradeTemplate`** (`POST` on the template routes).
2. A trade is created from those terms; the backend writes a **`Trade`** row and the contract stores the matching on-chain `Trade`.
3. When the farmer (seller) ships, logistics details are recorded in a **`DeliveryManifest`**; only hashes are written on-chain.
4. Evidence (photos, weigh-bridge tickets) is pinned to IPFS and indexed in **`TradeEvidence`**.

## 2. `TradeTemplate` — reusable listing terms

| Field | Type | Required | Description | Validation / notes |
|---|---|---|---|---|
| `id` | Int | yes | Surrogate key. | Auto-increment. |
| `userAddress` | VarChar(255) | yes | Buyer wallet that owns the template. | FK → `User.walletAddress`, cascade delete. |
| `name` | VarChar(100) | yes | Human label, e.g. "Weekly maize 50kg". | Unique per `userAddress`. |
| `sellerAddress` | VarChar(255) | yes | Farmer/seller wallet. | Stellar address. |
| `amountUsdc` | VarChar(100) | yes | Order value as a decimal string. | Stored as string to avoid float rounding; parse with the shared money helpers. |
| `buyerLossBps` | Int | yes (default 5000) | Buyer's share of loss in a dispute, in basis points. | `buyerLossBps + sellerLossBps = 10000`. |
| `sellerLossBps` | Int | yes (default 5000) | Seller's share of loss. | Same invariant. |
| `createdAt` / `updatedAt` | DateTime | yes | Audit timestamps. | Managed by Prisma. |

The buyer is never persisted on a template beyond the owner — it is always the authenticated user at trade creation time.

## 3. `Trade` — a concrete produce order

| Field | Type | Description | On-chain counterpart |
|---|---|---|---|
| `tradeId` | VarChar(255), unique | Identifier from the contract. | `Trade.trade_id` (u64) |
| `buyerAddress` / `sellerAddress` | VarChar(255) | Lower-cased wallet addresses. | `buyer` / `seller` |
| `amountUsdc` | VarChar(100) | Escrowed amount, decimal string. | `amount` (i128, token base units) |
| `buyerLossBps` / `sellerLossBps` | Int | Loss-sharing ratio (sum 10000). | `buyer_loss_bps` / `seller_loss_bps` |
| `status` | `TradeStatus` | `PENDING_SIGNATURE`, `CREATED`, `FUNDED`, `DELIVERED`, `COMPLETED`, `DISPUTED`, `CANCELLED`, `EXPIRED`. | `TradeStatus` enum |
| `version` | Int | Optimistic-concurrency counter for status transitions. | — |
| `fundedAt` / `deliveredAt` / `completedAt` | DateTime? | Set once on the matching transition. | release-sequence timestamps |
| `expiresAt` | DateTime? | Deadline after which the sweeper may cancel and refund. | `expires_at` |
| `expiredAt` | DateTime? | Set when the sweeper's refund is submitted. | — |
| `archivedAt` / `archivedBy` | DateTime? / String? | Soft-archive marker (#454). | — |

## 4. `DeliveryManifest` — logistics

| Field | Type | Sensitivity | Description |
|---|---|---|---|
| `tradeId` | VarChar(255), unique | internal | One manifest per trade. |
| `driverName` | VarChar(255) | **PII** — mediator-only | Raw driver name. |
| `driverIdNumber` | VarChar(255) | **PII** — mediator-only | Raw driver ID number. |
| `vehicleRegistration` | VarChar(100) | internal | Plate / registration. |
| `routeDescription` | Text | internal | Free-text route. |
| `expectedDeliveryAt` | DateTime | internal | Promised delivery time. |
| `driverNameHash` / `driverIdHash` | VarChar(64) | public | SHA-256 hashes written on-chain. |

## 5. Privacy and data minimisation

- Only hashes of driver PII leave the database; raw values are restricted to mediators handling a dispute (see [`pii-encryption.md`](./pii-encryption.md)).
- Do not add produce descriptions, farm GPS coordinates, or phone numbers to on-chain structs; keep them off-chain per ADR-003.
- Exports must follow [`trade.export.routes.ts`](../backend/src/routes/trade.export.routes.ts) scoping (caller sees only their own trades).

## 6. Success, failure and escalation

| Situation | Expected behaviour | Escalation |
|---|---|---|
| Template saved with a duplicate `name` | Rejected by the `(userAddress, name)` unique constraint. | None — user renames. |
| Loss ratios do not sum to 10000 | Rejected by the contract (`loss ratios must sum to 10000`). | None. |
| Off-chain `amountUsdc` disagrees with on-chain `amount` | Treat chain as source of truth; reconcile via event sync. | Backend on-call per the README ownership map. |
| PII appears in logs or exports | Incident. | Follow [`runbooks/incident-response.md`](./runbooks/incident-response.md). |

## 7. Changing the dictionary

Any change to the models above must update this file, [`data-model-relationships.md`](./data-model-relationships.md), and ship a Prisma migration (see [`runbooks/database-migration.md`](./runbooks/database-migration.md)).
