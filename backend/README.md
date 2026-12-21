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

The pilot runbooks below describe how coordinators and participants operate
Amana during a pilot cohort. They follow the README safeguards: cooperative
eligibility is verified before onboarding, wallet keys and secrets are never
requested or shared in any channel, only the minimum personal data needed for
a trade is collected, and disputes are escalated to a mediator rather than
settled off-platform.

### Pilot Incident Communication Templates

Runbook and message templates: [`docs/pilot-incident-communication.md`](docs/pilot-incident-communication.md).

- **Coordinator responsibilities**: triage the incident, classify severity,
  send the matching template within the SLA window, keep a single incident
  thread, and record the resolution.
- **Participant responsibilities**: report the incident with the trade ID and
  a description of the symptom, never include wallet seed phrases, private
  keys, or full identity documents, and confirm receipt of the resolution.
- **Completion point**: the incident is complete once the coordinator posts
  the resolution template and the affected participant acknowledges it, or
  the incident is handed to a mediator for dispute escalation.
- **Safeguards**: templates never ask for secrets; payment or wallet issues
  are routed to the wallet-safety checklist; disputes are escalated to a
  mediator per the README escalation expectations.

Operational configuration (environment variables, all optional with the
defaults shown):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PILOT_INCIDENT_NOTIFY_CHANNEL` | `email` | Delivery channel for incident templates (`email`, `in_app`, `webhook`). |
| `PILOT_INCIDENT_WEBHOOK_URL` | _(unset)_ | Destination for `webhook` delivery; required only when the channel is `webhook`. |
| `PILOT_INCIDENT_SLA_SEV1_MINUTES` | `60` | Response SLA for critical incidents (funds at risk, settlement failure). |
| `PILOT_INCIDENT_SLA_SEV2_MINUTES` | `240` | Response SLA for degraded incidents (delayed evidence, notification failures). |
| `PILOT_INCIDENT_SLA_SEV3_MINUTES` | `1440` | Response SLA for informational incidents. |
| `PILOT_INCIDENT_ESCALATION_CONTACT` | _(unset)_ | Mediator/on-call contact used when an incident is escalated. |

Pilot-ready checklist:

- [ ] Coordinator can classify an incident and select the matching template.
- [ ] Templates contain no request for secrets or unnecessary personal data.
- [ ] SLA thresholds are configured for the cohort and delivery channel is reachable.
- [ ] Escalation path to a mediator is confirmed for dispute-related incidents.
- [ ] A representative scenario (e.g. delayed Proof-of-Delivery upload) completes end to end.

### Cohort Feedback Follow-Up Actions Tracker

Service and API behavior: `src/services/pilotFeedbackTracker.ts` and
`src/routes/pilotFeedback.ts` (mounted under the versioned API prefix).

- **Authorization**: coordinators (admin role) create, assign, and close
  actions; participants may only view actions linked to their own cohort
  membership and submit feedback for their own trades. All routes require
  authentication; admin routes use the existing admin auth middleware.
- **Data minimization**: actions store a cohort ID, category, summary, owner
  role, due date, and status. Free-text fields are length-limited and must not
  contain wallet secrets, credentials, or personal identifiers beyond the
  participant's platform user ID.
- **Status lifecycle**: `open` → `in_progress` → `blocked` (optional) →
  `done` → `verified`. Only coordinators move an action to `verified`.
- **Completion criteria**: the cohort feedback cycle is complete when every
  action is `verified` or explicitly `closed` with a documented rationale,
  and the cohort summary has been shared with participants.
- **Responsibilities**: participants submit feedback and confirm whether an
  action resolved their concern; coordinators triage feedback into actions,
  assign owners, and verify outcomes.

Pilot-ready checklist:

- [ ] Participant can submit feedback for their own trade only.
- [ ] Coordinator can create, assign, and verify a follow-up action.
- [ ] Non-coordinator requests to admin endpoints are rejected.
- [ ] Action payloads reject or omit secrets and unnecessary personal data.
- [ ] A representative feedback item moves from `open` to `verified`.

### Settlement Funnel Metric Definitions

Metric catalog: [`docs/settlement-funnel-metrics.md`](docs/settlement-funnel-metrics.md).

- **Intended users**: pilot coordinators, operations, and product/data
  analysts tracking trade completion and settlement outcomes.
- **Inputs**: trade lifecycle events (trade created, escrow funded,
  evidence submitted, delivery confirmed, settlement initiated, settlement
  completed or failed) keyed by trade ID and cohort, with no personal data.
- **Terminology**: uses the repository's trade and settlement terms
  consistently — *trade*, *escrow*, *Proof-of-Delivery*, *settlement*,
  *dispute* — and distinguishes *completed*, *failed*, and *disputed*
  outcomes.
- **Exposure**: metrics are computed by `src/services/settlementFunnelMetrics.ts`
  and exposed read-only to coordinators via the admin metrics endpoint; no
  raw participant data is returned.
- **Validation**: representative successful and failure scenarios (completed
  trade, failed settlement, disputed trade) are covered by tests.

Pilot-ready checklist:

- [ ] Each funnel stage has a documented definition and formula.
- [ ] Successful, failed, and disputed trade scenarios produce expected counts.
- [ ] Output contains no secrets or unnecessary personal data.
- [ ] Coordinators can read the metrics for their cohort.

### Pilot Verification Commands

```bash
# Pilot incident communication, feedback tracker, and settlement funnel tests
npx jest --config jest.config.js --forceExit --testPathPatterns='pilot|settlement-funnel' --verbose
```

## Notes

- `prisma/` contains schema and seed logic for the backend database.
- `src/` contains the Express server, routes, middleware, services, and docs.
- `dist/` is the compiled output directory created by `npm run build`.

## Repository Scope

This backend service lives inside the `backend/` folder of the Amana monorepo and provides the API, database, and infrastructure integration for the project.
