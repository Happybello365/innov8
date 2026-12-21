# Metrics and Analytics Schema

This document describes the privacy-safe event schema used by the frontend analytics layer.

## Goals
- Track key funnel transitions and failures
- Avoid sending PII, sensitive identifiers, or IP-like values
- Use a provider-agnostic wrapper so instrumentation is easy to maintain

## Event Types

### `funnel_step`
Used for transitions between important user steps.

Payload:
- `step`: string — the funnel step name
- `flow`: string (optional) — the flow or page context
- `target`: string (optional) — the destination or action target
- `status`: string (optional) — e.g. `started`, `completed`, `cancelled`

Example:
```json
{
  "step": "landing_to_trades",
  "flow": "landing",
  "target": "trades",
  "status": "started"
}
```

### `ui_failure`
Used for client-side UI errors and rendering problems.

Payload:
- `type`: string — error classification
- `message`: string (optional) — sanitized error message
- `source`: string (optional) — component or page context

### `api_failure`
Used for detected API-level failures.

Payload:
- `endpoint`: string — request endpoint
- `status`: number — HTTP response status code
- `method`: string — HTTP method
- `error`: string (optional) — sanitized error details

### `auth_event`
Used for wallet and authentication events.

Payload:
- `step`: string — auth step name
- `status`: string — `started`, `success`, or `failed`
- `error`: string (optional) — sanitized failure reason

### `admin_action`
Used for admin-only page visits and admin-initiated actions (e.g. viewing
the admin action history panel, treasury clawbacks). Complements
`api_failure`, which already fires automatically for any non-2xx admin API
response (including 403s from `adminMiddleware`).

Payload:
- `action`: string — the admin action or page name (e.g. `admin_audit_page_view`)
- `status`: string — `viewed`, `success`, or `failed`
- `reason`: string (optional) — failure classification, e.g. `forbidden`
- `page`: number (optional) — pagination context

No admin identity (wallet address) is included in this event's metadata;
`actorAddress` values are redacted by the `wallet`-key scrub rule below if
ever passed in.

## Privacy Rules
- Redact values for keys that include `email`, `name`, `address`, `wallet`, `token`, `jwt`, `session`, `ip`, or `phone`.
- Redact any string that matches common email, IP address, or wallet address patterns.
- Preserve only non-sensitive metadata useful for debugging and funnel analysis.

## Environment Configuration
The analytics wrapper supports provider configuration through public environment variables.

- `NEXT_PUBLIC_ANALYTICS_PROVIDER`: `plausible` | `custom` | `noop`
- `NEXT_PUBLIC_ANALYTICS_ENDPOINT`: custom endpoint URL for `custom` providers

In non-production environments, the analytics wrapper logs events to the console rather than sending them to an external service.

## Usage

The analytics wrapper lives at `frontend/src/lib/analytics.ts` and exposes the following helper functions:

- `trackEvent(eventName, payload)`
- `trackFunnelStep(step, metadata)`
- `trackFailure(errorType, metadata)`
- `trackApiFailure(endpoint, status, metadata)`
- `trackAuthEvent(step, status, metadata)`
- `trackAdminEvent(action, status, metadata)`

Example:
```ts
import { trackFunnelStep } from '@/lib/analytics';
trackFunnelStep('landing_to_trades', { flow: 'landing', target: 'trades', status: 'started' });
```

## Provider Configuration

- `NEXT_PUBLIC_ANALYTICS_PROVIDER`: `plausible` | `custom` | `noop`
- `NEXT_PUBLIC_ANALYTICS_ENDPOINT`: required only when `custom` is selected

When `NEXT_PUBLIC_ANALYTICS_PROVIDER` is unset or `noop`, events remain console-only in development.

## Pilot Trade Completion Metrics Review

This section defines the pilot review process for trade completion. It builds on
the README guidance for cooperative eligibility, wallet safety, mediator
responsibilities, and escalation expectations. The review is observational: it
measures how pilot trades move through the existing workflow and does not
change trade, escrow, or dispute behavior.

### Metric Definitions

All metrics are computed from aggregated, privacy-safe events (see Privacy
Rules above) and are reported as counts or rates only.

- **Completion rate**: completed trades divided by trades started in the review
  window. A trade is *completed* when both parties have confirmed release of
  escrow funds to the seller (or the mediator has resolved the trade in favor
  of a party) and the trade reaches its terminal `completed` state.
- **Time-to-completion**: elapsed time from trade creation to the terminal
  `completed` state, reported as median and p90 in hours. Trades still open at
  the end of the window are excluded from this metric and counted separately as
  *in-flight*.
- **Dispute rate**: trades that entered dispute divided by trades started in
  the review window. Disputes resolved by a mediator are counted once, at the
  point the dispute is opened.
- **Escalation rate**: disputes escalated to a mediator divided by disputes
  opened, showing how often participants use the README escalation path.
- **Cancellation rate**: trades cancelled before completion divided by trades
  started.
- **In-flight count**: trades started but not yet in a terminal state at the
  end of the window.

### Responsibilities

**Coordinator (pilot operator)**
- Recruits eligible participants and confirms cooperative eligibility per the
  README before onboarding.
- Ensures participants have completed wallet setup and understand wallet safety
  guidance (never share seed phrases or private keys).
- Runs the review on the cadence below, aggregates metrics, and shares a
  summary with participants.
- Tracks disputes and confirms mediator escalation follows the README process.
- Does not request secrets, seed phrases, or unnecessary personal data from
  participants.

**Participant (buyer or seller)**
- Completes trades through the standard workflow and confirms completion only
  after funds or goods are received as agreed.
- Uses the in-app dispute flow first; escalates to a mediator only when the
  README escalation criteria are met.
- Reports blockers or workflow issues to the coordinator without sharing
  wallet secrets or personal identifiers.

**Mediator**
- Resolves escalated disputes per the README mediator responsibilities.
- Confirms the resolution outcome so the trade reaches a terminal state and is
  reflected in the metrics.

### Review Cadence

- **Weekly** during the pilot: coordinator aggregates the metrics above for the
  trailing seven days and reviews open disputes and in-flight trades.
- **End of pilot**: a final review compares completion rate, time-to-completion,
  dispute rate, and escalation rate against the pilot completion criteria.

### Completion Criteria

The pilot workflow is considered complete for a trade when the trade reaches a
terminal state (`completed` or `cancelled`) and, for disputes, a mediator
resolution has been recorded. The pilot itself is ready to conclude when:

- Completion rate meets the target agreed at pilot kickoff.
- Median time-to-completion is within the agreed target.
- Dispute and escalation rates are reviewed and any recurring blockers are
  documented.
- No open disputes remain unresolved without a documented next step.

### Privacy-Safe Aggregation Rules

- Metrics are computed from aggregated counts and durations only. Reports must
  not include wallet addresses, emails, names, IP addresses, or any other PII.
- Do not join analytics events with on-chain addresses or participant lists in
  shared reports.
- Small cohorts that could identify an individual participant (for example, a
  single trade in a category) must be suppressed or grouped before sharing.
- Follow the Privacy Rules above: any metadata passed through the analytics
  wrapper is scrubbed for sensitive keys and patterns before storage.

### Pilot-Ready Checklist

- [ ] Participants confirmed eligible per README cooperative eligibility.
- [ ] Wallet setup and wallet safety guidance shared (no secrets requested).
- [ ] Coordinator can view aggregated completion, time-to-completion, dispute,
      and escalation metrics for the review window.
- [ ] Dispute and mediator escalation paths verified against README guidance.
- [ ] A representative pilot trade completed end to end, including a dispute
      scenario resolved by a mediator.
- [ ] Review cadence and completion criteria agreed and documented.
- [ ] Shared reports verified to contain no wallet addresses or other PII.
=======
