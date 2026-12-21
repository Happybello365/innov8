# 🌾 Amana Backend Service

The official Node.js/TypeScript backend for **Amana**, a decentralized escrow protocol designed to secure agricultural trade across different regions.

Amana eliminates the "Trust Gap" between buyers and sellers using Soroban Smart Contracts on the Stellar network, ensuring fair trade even when parties are hundreds of miles apart.

## About Amana

**Amana** provides a programmable safety net for regional commodity trading:

- **Smart Escrow**: Secure funds holding using cNGN/stablecoins on the Stellar network
- **Dynamic Loss Sharing**: Negotiable risk-sharing ratios (e.g., 50/50, 70/30) for handling transit accidents
- **Proof-of-Delivery (PoD)**: Mandatory video-based verification involving buyer and driver
- **Automated Settlement**: Flat 1% platform fee deducted upon successful trade completion
- **Volatility Protection**: Stellar Path Payments allow users to pay in local currency (NGN) while locking value in cNGN

## Backend Responsibilities

This service provides the API and infrastructure integration layer for the Amana escrow protocol.
It handles trade orchestration, Supabase metadata, IPFS/Pinata uploads, Stellar payment bridging, and OpenTelemetry tracing.

## Features

- Node.js + TypeScript backend service
- Express API server
- Prisma ORM for database access
- Supabase integration for off-chain metadata
- Pinata SDK for IPFS uploads
- Stellar SDK for transaction and wallet interactions
- OpenTelemetry tracing with Jaeger/Prometheus/Zipkin exporters
- Jest test suite for backend behavior

## Getting Started

### Prerequisites

- Node.js 20+ / npm
- Access to required environment variables
- Supabase database and/or Redis as required by your environment

### Install dependencies

```bash
cd backend
npm install
```

### Environment

Copy the example env files and configure your secrets:

```bash
cp .env.example .env
cp .env.tracing.example .env.tracing
```

### Run in development

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Run production

```bash
npm run start
```

### Tests

```bash
npm test
```

### Admin Auth Regression Suite

A dedicated CI regression suite (`src/__tests__/admin.auth.ci-regression.test.ts`) covers
admin route authentication and authorization. It validates feature gating, JWT validation,
wallet allowlist enforcement, token revocation, and error response shape consistency.

Run it locally:

```bash
# Using pnpm
pnpm jest --config jest.config.js --forceExit --detectOpenHandles --testPathPatterns='admin\.auth\.ci-regression' --verbose

# Using npm
npx jest --config jest.config.js --forceExit --detectOpenHandles --testPathPatterns='admin\.auth\.ci-regression' --verbose
```

CI runs this suite as a separate named step (`Admin auth regression suite`) so any
regression in admin authentication causes CI to fail independently of the full test suite.

## API Versioning

The public HTTP API is versioned by URL path prefix (`/api/v1`, `/api/v2`, ...).
Backward-compatibility guarantees, the deprecation lifecycle, sunset timelines,
and client migration rules are documented in
[`docs/api-versioning.md`](docs/api-versioning.md).

## Evidence Data Lifecycle

How trade evidence (Proof-of-Delivery videos, photos, documents) is collected,
pinned to IPFS via Pinata, retained, deleted, and shared during disputes is
documented in [`docs/evidence-data-lifecycle.md`](docs/evidence-data-lifecycle.md).

## Cooperative Exit and Data Export

The pilot cooperative exit workflow lets a cooperative wind down on Amana and
take its data with it. This section covers the backend/operational side; the
participant-facing steps and the pilot checklist live in the repository README.

### Responsibilities

- **Coordinator** (cooperative admin): initiates the exit, confirms that all
  open trades are settled or escalated, and requests the cooperative-level
  export. The coordinator is the only role allowed to call the cooperative
  export endpoint.
- **Participants**: review and download their own data through the existing
  account export route before the cooperative is archived. Participants do not
  need coordinator credentials to export their own data.
- **Mediator**: owns any trade still in dispute. An exit cannot complete while
  a dispute is open; the coordinator must wait for mediator resolution or
  escalation per the README dispute-escalation guidance.

### Endpoints and authorization

- `GET /api/v1/cooperatives/:cooperativeId/export` — cooperative-level export.
  Requires an authenticated coordinator session scoped to that cooperative
  (JWT plus cooperative membership check). Non-coordinators and coordinators of
  other cooperatives receive `403`.
- `GET /api/v1/account/export` — existing per-account data export. Requires an
  authenticated session for the account being exported; used by participants
  during exit.
- `DELETE /api/v1/account` — existing account deletion route. Unchanged by this
  workflow; it remains the way a participant removes their own account after
  exporting.

### Data minimization and privacy

- Exports contain only data the caller is authorized to see: trade metadata,
  settlement records, and cooperative membership for the requesting
  cooperative. They never include wallet private keys, seed phrases, API
  credentials, or other secrets, and never include participants' personal data
  beyond what the participant already shared with the cooperative.
- Evidence files (Proof-of-Delivery videos, photos, documents) are referenced by
  their existing IPFS identifiers rather than re-uploaded or bundled; retention
  and deletion follow [`docs/evidence-data-lifecycle.md`](docs/evidence-data-lifecycle.md).
- Export requests are logged with the requesting user and cooperative for audit
  purposes only.

### Export snapshots and retention

- Each cooperative export is stored as a snapshot record tied to the
  cooperative and the requesting coordinator, so the export can be re-downloaded
  during the exit window without regenerating it.
- Snapshots are retained for the pilot exit window configured by
  `COOPERATIVE_EXPORT_RETENTION_DAYS` (default 30 days) and then purged by the
  existing cleanup job. Account-level exports follow the same retention setting.
- Operators must ensure the storage bucket used for export snapshots is private
  and that the cleanup job is scheduled in the deployment environment.

### Completion point

The workflow is complete when: every open trade is settled or resolved by a
mediator, the coordinator has downloaded the cooperative export snapshot, and
each participant has exported their own data (or explicitly declined). After
that point the cooperative is archived and the snapshot is subject to the
retention window above.

### Required configuration

- Coordinator authentication (JWT signing keys and cooperative membership data)
  must be configured as for the existing admin/auth routes.
- `COOPERATIVE_EXPORT_RETENTION_DAYS` — snapshot retention window in days.
- Private storage credentials for export snapshots, as used by the existing
  evidence storage configuration.

## Notes
=======

- `prisma/` contains schema and seed logic for the backend database.
- `src/` contains the Express server, routes, middleware, services, and docs.
- `dist/` is the compiled output directory created by `npm run build`.

## Repository Scope

This backend service lives inside the `backend/` folder of the Amana monorepo and provides the API, database, and infrastructure integration for the project.
