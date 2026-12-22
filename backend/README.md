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

## Pilot Operations

Operational runbooks for pilot participants and coordinators live in
[`docs/pilot/`](docs/pilot/):

- [`docs/pilot/first-funded-trade-checklist.md`](docs/pilot/first-funded-trade-checklist.md) —
  facilitator checklist for the first funded trade, including coordinator and
  participant responsibilities and the definition of "workflow complete".
- [`docs/pilot/role-training-session.md`](docs/pilot/role-training-session.md) —
  farmer and buyer role training session agenda, responsibilities, and
  completion criteria.
- [`docs/pilot/regional-produce-onboarding-template.md`](docs/pilot/regional-produce-onboarding-template.md) —
  template for onboarding a regional produce cohort.
- [`docs/pilot/settlement-reconciliation-cadence.md`](docs/pilot/settlement-reconciliation-cadence.md) —
  cadence, ownership, and escalation path for settlement reconciliation.

These documents are operational documentation only; they do not change API
behavior, request additional personal data, or ask participants for secrets.

### Pilot operational configuration

The pilot runbooks depend on the following configuration:

- `PILOT_MAX_TRADE_AMOUNT_USDC` — upper bound (in USDC) for a single pilot trade.
  Trades above this amount are rejected by the pilot guard.
- `pilot_trade_cap` feature flag — when enabled, enforces the pilot trade cap
  above; when disabled, the cap is not applied.
- Reconciliation threshold environment variables (see
  [`docs/pilot/settlement-reconciliation-cadence.md`](docs/pilot/settlement-reconciliation-cadence.md)
  for the authoritative list and defaults) — control when a settlement is
  flagged for manual reconciliation.

### Pilot reconciliation and reporting endpoints

Reconciliation and reporting endpoints used by the pilot cadence are documented
in [`docs/pilot/settlement-reconciliation-cadence.md`](docs/pilot/settlement-reconciliation-cadence.md).
They follow the same authentication and authorization rules as the rest of the
API and return minimized, non-sensitive fields only.

### Pilot verification

Regression evidence for the pilot workflow is produced by the pilot verification
script (`scripts/verify-pilot-workflow.sh`). Run it locally to confirm the pilot
checklist, configuration, and reconciliation behavior remain intact:

```bash
cd backend
bash scripts/verify-pilot-workflow.sh
```

## Notes
=======

- `prisma/` contains schema and seed logic for the backend database.
- `src/` contains the Express server, routes, middleware, services, and docs.
- `dist/` is the compiled output directory created by `npm run build`.

## Repository Scope

This backend service lives inside the `backend/` folder of the Amana monorepo and provides the API, database, and infrastructure integration for the project.
