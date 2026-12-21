# Architecture and Data Flow

This document describes the backend architecture, the main data flows, and the
service ownership map for the innov8 platform. It is the entry point for
contributors and operators who need to understand how the backend is wired
together and who to contact when something breaks.

## Ownership map

The table below maps each area of the platform to a primary owner role, a
backup owner role, and the escalation path. Owners are expressed as **roles**
(not individuals) so this document does not embed personal data. Role
membership is maintained in the team directory referenced from the README.

| Area | Primary owner | Backup owner | Escalation path |
| --- | --- | --- | --- |
| Backend API (`backend/`) | Backend lead | Backend on-call | Backend lead → Engineering manager → Security on-call (for auth/PII) |
| Data layer (DB, migrations, seeds) | Backend lead | Data steward | Backend lead → Data steward → Engineering manager |
| Frontend web app (`frontend/`) | Frontend lead | Frontend on-call | Frontend lead → Engineering manager |
| Mobile app (`mobile/`) | Mobile lead | Mobile on-call | Mobile lead → Engineering manager |
| Smart contracts (`contracts/`) | Contracts lead | Security reviewer | Contracts lead → Security reviewer → Security on-call |
| CI / release tooling | Release engineer | Backend lead | Release engineer → Engineering manager |

### Escalation tiers

1. **Primary owner** — first responder for questions, reviews, and incidents in
their area. Reachable through the team channel listed in the README.
2. **Backup owner** — takes over when the primary is unavailable (time zones,
   leave, or incident overload).
3. **Security / on-call escalation** — for suspected secret exposure, PII
   incidents, authorization bugs, or contract security issues. Page the
   security on-call through the incident process; never paste secrets, tokens,
   or personal data into issues, PRs, or chat.

### How to reach owners

- Use the team communication channels documented in the top-level `README.md`.
- For security-sensitive reports, follow the responsible disclosure process in
  the repository security policy rather than opening a public issue.
- Do not include credentials, API keys, or customer PII in escalation messages;
  reference the affected resource by ID instead.

### Updating this map

When an area gains or loses an owner, or an escalation path changes, update the
corresponding row in the table above in the same pull request that changes the
responsibility. Keep owners as roles, not names, and keep this document free of
secrets and PII.

## High-level layers

- **API layer** (`backend/src/routes`, controllers): validates requests, enforces
authorization, and shapes responses.
- **Service layer** (`backend/src/services`): business logic, orchestration, and
transaction building.
- **Integration layer** (`backend/src/stellar`, `backend/src/payments`): talks to
Horizon/Soroban, builds and submits Stellar transactions, and reconciles results.
- **Persistence layer** (`backend/src/models`, migrations): stores escrow state,
orders, and payment records.

## Request flow

1. A client calls an API endpoint (for example, to fund an escrow or trigger a
   payout).
2. The controller validates input and checks authorization.
3. The service layer assembles the operation, including any path-payment
   parameters.
4. The integration layer submits the transaction to Stellar and records the
   result.
5. The persistence layer stores the final state and any reconciliation data.

## Path payments (NGN to cNGN)

Innov8 lets buyers pay in NGN while the escrow settles in cNGN. This is done with
a Stellar **path payment**, which converts one asset into another during the same
transaction.

### In plain language

- The buyer sends NGN (or an NGN-backed asset).
- Stellar finds a route through the order book that converts NGN into cNGN.
- The escrow receives cNGN, and the buyer's NGN is spent.
- If no route can deliver the required cNGN within the buyer's limits, the
  transaction fails and nothing is moved.

### Slippage

Slippage is the difference between the amount you expect to receive and the
amount you actually receive after the conversion. Prices can move between the
moment a payment is prepared and the moment it settles.

To protect users, every path payment carries a **destination minimum** (the
least cNGN the escrow will accept) and a **source maximum** (the most NGN the
buyer will spend). If the market cannot meet those limits, the payment is
rejected rather than executed at a worse rate. Users should treat these limits
as their slippage tolerance: a tighter limit means less risk of a bad rate but a
higher chance the payment needs to be retried.

### Fees

A path payment can involve several costs:

- **Network fee**: the Stellar base fee for submitting the transaction.
- **Conversion cost**: the effective rate achieved through the order book,
  which is bounded by the slippage limits above.
- **Service fee**: any platform fee configured for the escrow flow.

All fees are surfaced before submission so the buyer can see the total cost of
the payment.

### Retry behavior and failure states

Path payments can fail for reasons outside the user's control, such as a route
disappearing or the rate moving past the slippage limit. The backend handles
this as follows:

- **No route / insufficient liquidity**: the payment is rejected and the user is
  asked to retry, optionally with a wider slippage tolerance.
- **Slippage exceeded**: the transaction is not submitted; the user can refresh
  the quote and retry.
- **Transient network errors**: the submission is retried with backoff up to a
  configured limit.
- **Definitive failures** (for example, insufficient balance or an invalid
  destination): the payment is marked failed and the user is shown a clear
  reason.

Retries never double-spend: each attempt is idempotent and reconciled against
the recorded payment intent before a new submission is made. Failure states are
persisted so operators can audit what happened without exposing secrets or
personal data.

## Data flow overview

The backend exposes a REST API consumed by the web and mobile clients. Requests
are authenticated, validated, and then handled by the service layer, which
persists state through the data layer. Smart contracts on-chain hold escrow
state and are reconciled by backend jobs. See the sections below for the
detailed flows.

## Cooperative-level activity dashboard

The cooperative-level activity dashboard gives cooperative administrators and
operations staff a trustworthy, aggregate view of trade completion, settlement
outcomes, and pilot progress for their cooperative. It is intentionally
cooperative-scoped: a viewer only sees activity for the cooperative(s) they are
authorized to administer, and the dashboard never exposes secrets or
unnecessary personal data.

### Intended users

- **Cooperative administrators** — monitor trade completion and settlement
  outcomes for their cooperative and track pilot progress.
- **Operations staff** — investigate failed or pending settlements and confirm
  that payouts are progressing.
- **Pilot stakeholders** — review aggregate pilot progress without needing
  access to individual farmer or buyer records.

Access is enforced by the existing authorization rules: the dashboard reuses
the same cooperative membership checks as the rest of the API and returns only
aggregates for cooperatives the caller is permitted to view.

### Inputs

All inputs are derived from existing persisted records (orders, escrow state,
settlement/payment records, and pilot configuration) using the existing domain
rules and helpers rather than duplicating trade or settlement logic. The
dashboard accepts:

- **Cooperative identifier** — scopes every metric to a single cooperative.
- **Date range** — inclusive start/end timestamps for the reporting window.
- **Optional trade/settlement status filters** — narrow results to specific
  lifecycle states (for example, completed, pending, failed).

### Metrics and terminology

Metrics use the same trade and settlement terminology as the rest of the
platform:

- **Trade completion** — count and rate of trades that reached a completed
  state within the window, relative to trades started in the window.
- **Settlement outcomes** — counts of settled, pending, and failed settlements,
  with failure reasons grouped by category (for example, slippage exceeded,
  no route, insufficient balance).
- **Pilot progress** — aggregate progress against the configured pilot targets
  (for example, trades completed and settlements confirmed).

### Measurable outcomes

- Cooperative administrators can answer "how many trades completed and how did
  settlements resolve in this window?" from a single view.
- Failed settlements are attributable to a category so operations can act on
  them.
- Pilot progress is visible as aggregate counts against configured targets.

### Privacy and data minimization

- The dashboard returns **aggregates only** — counts, rates, and grouped
  failure categories. It does not return farmer, buyer, or counterparty
  personal data.
- Records are referenced by internal identifiers where needed for drill-down
  authorization, never by names, phone numbers, or account secrets.
- Authorization is checked before any aggregation runs, and cooperative
  scoping is applied in the query so unauthorized cooperatives are never
  included in results.
- No credentials, API keys, or tokens are surfaced in dashboard responses or
  logs.

### Validation scenarios

Representative cases used to validate the dashboard:

- **Successful trade lifecycle** — a trade that is funded, completed, and
  settled appears in trade completion and settled settlement counts.
- **Failed settlement** — a settlement that fails (for example, slippage
  exceeded) is counted under failed settlements with the correct failure
  category and is excluded from settled counts.
- **Pending settlement** — a settlement still in progress is counted as
  pending and not as settled or failed.
- **Empty window** — a date range with no activity returns zeroed metrics
  rather than an error.
- **Authorization regression** — a caller without access to a cooperative
  receives no data for that cooperative, preserving existing authorization
  behavior.
- **Privacy regression** — responses contain no personal data fields and no
  secrets.

### Operational configuration

- The dashboard reuses existing cooperative authorization and domain helpers;
  no new secrets or credentials are required.
- Reporting windows and pilot targets are read from existing configuration so
  operators can adjust them without code changes.
- Failures are logged with identifiers and categories only, never with
  personal data or secrets.
