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

## Pilot Cooperative Activation

The end-to-end process for onboarding a pilot cooperative — coordinator and
participant responsibilities, wallet safety rules, privacy/data-minimization
expectations, mediator escalation, and the completion criteria — is documented
in the root runbook: [`../docs/pilot-cooperative-activation.md`](../docs/pilot-cooperative-activation.md).

Operational configuration for coordinators and operators:

- **Pilot API endpoint**: the versioned base URL (e.g. `https://<pilot-host>/api/v1`)
  exposed by this service; confirm the active version in
  [`docs/api-versioning.md`](docs/api-versioning.md).
- **Required environment variables**: configure the values listed in
  `.env.example` (database/Supabase connection, Stellar network and contract
  IDs, Pinata credentials, admin auth feature flag and allowlist). Never commit
  secret values to the repository or share them in pilot channels.
- **Wallet allowlist provisioning**: coordinators supply only the public wallet
  addresses of pilot participants to operators, who add them through the
  existing admin allowlist mechanism. No other personal data is required.
- **Wallet safety rule**: activation never requires recovery phrases, seed
  phrases, or private keys. Any request for them is a red flag and must be
  escalated per the runbook.

This runbook is documentation-only: backend behavior is unchanged. The
existing admin auth regression suite (see above) remains the verification gate
for authentication and allowlist behavior.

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

