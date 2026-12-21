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

## Trade State Empty-State Guidance

When a trade list or trade detail view has no records to show, the API returns an
empty collection (`[]` or `null` for a single trade) rather than an error. Clients
should render state-specific guidance instead of a blank screen. This audit defines
the intended users, inputs, and measurable outcome for that guidance.

### Intended users

- **Farmers / sellers** tracking trades they have created or are awaiting settlement.
- **Buyers** tracking trades they have funded or are awaiting delivery confirmation.
- **Cooperative coordinators** monitoring trades across their members.

### Inputs

- The authenticated user's role and wallet identity (used only to scope the query;
  never echoed back in empty-state copy).
- The requested trade state filter (e.g. `pending`, `funded`, `in_transit`,
  `delivered`, `completed`, `disputed`, `cancelled`).
- The API response: an empty list or `null` trade, with no error status.

### Empty-state guidance by trade state

| Trade state | Guidance shown to the user |
| --- | --- |
| `pending` | "No trades awaiting funding. Create a trade to get started." |
| `funded` | "No funded trades yet. Funds are held in escrow once a buyer funds a trade." |
| `in_transit` | "No trades in transit. Trades appear here after dispatch." |
| `delivered` | "No deliveries awaiting confirmation. Proof-of-Delivery is required to settle." |
| `completed` | "No completed trades yet. Settled trades appear here after the 1% platform fee is deducted." |
| `disputed` | "No open disputes. Disputes appear here while loss sharing is being resolved." |
| `cancelled` | "No cancelled trades." |
| no filter | "You have no trades yet. Create a trade to begin." |

Guidance must use consistent trade and settlement terminology (escrow, funding,
Proof-of-Delivery, settlement, platform fee, dispute, loss sharing) and must not
include wallet addresses, personal data, or secrets.

### Measurable outcome

- 100% of trade states above render a non-empty guidance message when the API
  returns an empty result.
- Zero empty-state responses expose wallet addresses, personal data, or secrets.
- Empty-state copy is covered by regression tests for both successful (populated)
  and failure (empty / error) scenarios.

### Validation scenarios

- **Successful**: a user with trades in a given state receives the populated list;
  empty-state guidance is not shown.
- **Empty**: a user with no trades in a given state receives the state-specific
  guidance message above.
- **Failure**: an API error (non-2xx) is surfaced as an error state, not as
  empty-state guidance, so users can distinguish "no trades" from "could not load".

## Notes

- `prisma/` contains schema and seed logic for the backend database.
- `src/` contains the Express server, routes, middleware, services, and docs.
- `dist/` is the compiled output directory created by `npm run build`.

## Repository Scope

This backend service lives inside the `backend/` folder of the Amana monorepo and provides the API, database, and infrastructure integration for the project.
