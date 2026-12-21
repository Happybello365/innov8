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

## Pilot Workflows

The pilot area exposes four focused workflows under `/api/v1/pilot`. They reuse
existing domain rules (cooperative eligibility, wallet safety, mediator
responsibilities, and dispute escalation) rather than duplicating them.

| Workflow | Endpoint | Who may call it | Completion state |
| --- | --- | --- | --- |
| Participant consent collection | `POST /api/v1/pilot/consents`, `GET /api/v1/pilot/consents/me` | Any authenticated participant (`authMiddleware`) | `consent.completedAt` is set once the participant accepts the current consent version |
| Coordinator handover checklist | `POST /api/v1/pilot/handover`, `PATCH /api/v1/pilot/handover/:id/items/:itemId` | Pilot coordinators (admin allowlist) | `handover.status === 'completed'` when every required item is checked |
| Dispute escalation contact | `POST /api/v1/pilot/escalations`, `GET /api/v1/pilot/escalations/:id` | Participants open; mediators/admins triage (`authMiddleware` + mediator/admin allowlist) | `escalation.status === 'resolved'` after a mediator records an outcome |
| Cooperative payout confirmation survey | `POST /api/v1/pilot/payout-surveys`, `GET /api/v1/pilot/payout-surveys/summary` | Participants submit; admins read the summary | `survey.submittedAt` is set; summary is complete when all invited cooperatives have responded |

### Authorization

- All pilot routes are mounted behind `authMiddleware`; unauthenticated requests
  receive `401` in the standard error shape.
- Coordinator-only actions (handover checklist creation/updates) and mediator
  triage actions (escalation resolution, payout survey summary) additionally
  require the caller's wallet to be present in the configured admin/mediator
  allowlists. Non-allowlisted callers receive `403`.
- Participants can only read and write their own consent, escalation, and survey
  records; cross-participant access is rejected.

### Data minimization and privacy

- Pilot payloads never request secrets: no private keys, seed phrases, wallet
  passwords, or API credentials. Wallet addresses are the only identifier
  required, and they are validated with the existing Stellar address helper.
- Only the minimum personal data needed to run the pilot is collected (display
  name, role, cooperative name, free-text feedback). Contact details are
  optional and are stored only when the participant chooses to provide them for
  escalation follow-up.
- Any read of stored PII (consent contact details, escalation contact details)
  is recorded through the existing `piiAudit` helper so access is auditable.
- Handover and escalation records are appended to the existing audit chain
  (`auditChain`), giving a tamper-evident trail of who changed what and when.
- Dispute escalation follows the README escalation expectations: participants
  raise an escalation, a mediator triages it, and unresolved items are handed to
  the coordinator rather than settled unilaterally.

### Operational configuration

- `PILOT_ADMIN_WALLETS` / `PILOT_MEDIATOR_WALLETS` (comma-separated Stellar
  addresses) control the coordinator and mediator allowlists. If unset, the
  existing admin allowlist configuration is used.
- `PILOT_CONSENT_VERSION` identifies the current consent text version; bumping
  it requires participants to re-accept.
- No new secrets are introduced by these workflows.

### Running the pilot verification

```bash
# Pilot workflow regression tests
npx jest --config jest.config.js --forceExit --testPathPatterns='pilot\.' --verbose

# End-to-end pilot scenario check (no secrets or real PII required)
npm run pilot:verify
```

The verification script walks a representative pilot scenario (consent →
handover → payout survey → simulated dispute escalation) against a local or
staging environment and asserts that no secrets or unnecessary personal data are
requested.

## Notes
=======

- `prisma/` contains schema and seed logic for the backend database.
- `src/` contains the Express server, routes, middleware, services, and docs.
- `dist/` is the compiled output directory created by `npm run build`.

## Repository Scope

This backend service lives inside the `backend/` folder of the Amana monorepo and provides the API, database, and infrastructure integration for the project.
