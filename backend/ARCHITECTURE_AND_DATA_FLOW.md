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

## Trade completion event taxonomy

Trade completion events are the canonical, privacy-safe record of how a trade
moves through its lifecycle. They power operational dashboards, settlement
reconciliation, and pilot progress reporting without exposing secrets or
unnecessary personal data.

### Intended users

- **Operators and support** — triage stuck or failed trades and confirm
  settlement outcomes.
- **Data / analytics** — measure trade completion rates, settlement latency, and
  pilot progress.
- **Backend and contracts engineers** — reconcile on-chain escrow state with
  backend records.

### Inputs

Each event is derived from existing domain records rather than duplicated
business logic: the trade/order record, the escrow state, the payment intent
and its reconciliation result, and the Stellar transaction outcome. Events
reference resources by **opaque ID** (trade ID, escrow ID, transaction hash)
and never include buyer/seller names, contact details, wallet secrets, or
signing keys.

### Event taxonomy

Events use consistent trade and settlement terminology. Every event carries a
`trade_id`, an `event_type`, a `timestamp`, and a `settlement_outcome` where
applicable.

| Event type | Meaning | Settlement outcome |
| --- | --- | --- |
| `trade.created` | Trade record created and awaiting funding. | `pending` |
| `trade.funded` | Buyer funds the escrow (path payment submitted). | `pending` |
| `trade.funded_confirmed` | Escrow funding confirmed on-chain. | `settled` |
| `trade.delivered` | Seller marks the trade delivered. | `pending` |
| `trade.completed` | Buyer confirms completion; escrow release initiated. | `pending` |
| `trade.settled` | Escrow released and payout reconciled. | `settled` |
| `trade.cancelled` | Trade cancelled before settlement. | `cancelled` |
| `trade.failed` | Trade failed (e.g. funding or settlement error). | `failed` |
| `trade.disputed` | Trade moved to dispute resolution. | `disputed` |

`settlement_outcome` is one of `pending`, `settled`, `cancelled`, `failed`, or
`disputed`, and is the single field used to compute completion and pilot
progress metrics.

### Measurable outcome

- **Trade completion rate** — `trade.settled` divided by `trade.created` over a
  period.
- **Settlement latency** — time between `trade.completed` and `trade.settled`.
- **Failure breakdown** — counts of `trade.failed` and `trade.disputed` by
  reason code, used to prioritise fixes.
- **Pilot progress** — cumulative `trade.settled` count against the pilot target.

### Validation scenarios

Representative lifecycle cases used to validate the taxonomy:

- **Successful trade**: `trade.created` → `trade.funded` →
  `trade.funded_confirmed` → `trade.delivered` → `trade.completed` →
  `trade.settled` (final outcome `settled`).
- **Funding failure**: `trade.created` → `trade.funded` → `trade.failed`
  (final outcome `failed`, reason recorded without PII).
- **Cancelled before funding**: `trade.created` → `trade.cancelled` (final
  outcome `cancelled`).
- **Disputed trade**: `trade.created` → … → `trade.completed` →
  `trade.disputed` (final outcome `disputed`).

Regression coverage must confirm that existing trade and escrow behavior is
unchanged and that no event payload contains secrets or personal data.

### Operational configuration

Event emission is controlled by the existing trade/escrow configuration; no
new secrets are required. Operators can enable or disable emission per
environment through the standard backend configuration, and events are written
to the same persistence layer used for reconciliation so they can be audited
without exposing sensitive data.
