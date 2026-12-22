# Pilot Settlement Reconciliation Cadence

This document defines the settlement reconciliation cadence for the innov8 pilot. It describes how the platform's existing reconciliation services are scheduled and operated during the pilot, who is responsible for each step, when the workflow is considered complete, and the wallet-safety, privacy, and dispute-escalation safeguards that apply.

It reuses the existing reconciliation services rather than introducing new logic:

- `dailyReconciliation.service.ts` — daily ledger-vs-on-chain sweep
- `treasuryReconciliation.service.ts` — nightly treasury drift check using `RECONCILIATION_WARNING_THRESHOLD_BPS` and `RECONCILIATION_CRITICAL_THRESHOLD_BPS`
- `streamReconciliation.service.ts` — stream reconciliation
- `payoutIntent.service.ts` — payout intent idempotency and reconciliation

## 1. Cadence Overview

| Cadence | Job | Service | Purpose |
| --- | --- | --- | --- |
| Daily | Ledger-vs-on-chain sweep | `dailyReconciliation.service.ts` | Confirm recorded ledger balances match on-chain balances for all pilot wallets and settlement accounts. |
| Nightly | Treasury drift check | `treasuryReconciliation.service.ts` | Compare treasury balances against expected totals and raise warnings/criticals using the configured bps thresholds. |
| Nightly | Stream reconciliation | `streamReconciliation.service.ts` | Reconcile active payment streams against their expected accrual and settlement state. |
| On demand / per payout | Payout intent reconciliation | `payoutIntent.service.ts` | Verify payout intents are idempotent, deduplicated, and settled exactly once. |
| Weekly | Drift report review | Coordinator (manual) | Review the week's drift reports, triage alerts, and record outcomes. |

All jobs run on the platform's existing scheduler. No new job runner is required; the cadence is configured through the existing operational configuration described in Section 6.

## 2. Responsibilities

### Coordinator (pilot operator)

- Ensure the daily sweep, nightly treasury drift check, nightly stream reconciliation, and payout intent reconciliation jobs are enabled and running on schedule.
- Review the nightly drift report each business day and triage any warning or critical alerts before the weekly review.
- Confirm that payout intents are reconciled and that no duplicate or stuck intents remain open.
- Record triage outcomes (acknowledged, resolved, escalated) in the pilot operations log.
- Hand off any drift that affects a disputed trade to the dispute-escalation process (Section 5).
- Keep operational configuration (thresholds, schedules) current and documented.

### Participant (pilot cooperative member)

- Keep wallet and settlement account details up to date through the platform's existing profile/settings flows.
- Report suspected settlement discrepancies through the platform's support channel rather than sharing wallet secrets or private keys.
- Respond to coordinator requests for clarification about a disputed trade within the pilot's agreed response window.
- Review their own settlement summaries in the platform UI; participants do not run reconciliation jobs.

### Platform (automated)

- Execute the scheduled reconciliation jobs and emit drift reports and alerts.
- Apply the configured warning/critical thresholds from `treasuryReconciliation.service.ts`.
- Enforce payout intent idempotency in `payoutIntent.service.ts` so retries never double-settle.

## 3. Completion Point

The reconciliation workflow for a given period is **complete** when:

1. The daily ledger-vs-on-chain sweep has run for every day in the period with no unresolved critical alerts.
2. The nightly treasury drift check has run and every warning/critical alert has been triaged (acknowledged and either resolved or escalated).
3. Stream reconciliation has run and any stream discrepancies are resolved or escalated.
4. Payout intents for the period are reconciled with no open duplicates or stuck intents.
5. The weekly drift report has been reviewed by the coordinator and the triage outcomes recorded.

Until all five conditions are met, the period remains **open** and the coordinator must not mark settlement as complete.

## 4. Wallet-Safety and Privacy Rules

Reconciliation reports and alerts must follow the README's wallet-safety and privacy safeguards:

- **No secrets.** Reports, alerts, logs, and the operations log must never contain private keys, seed phrases, API keys, webhook secrets, or signing material. Reference wallets and accounts by their public identifiers only.
- **No unnecessary PII.** Reports must minimize personal data: use participant/cooperative identifiers rather than names, emails, or addresses. Include only the fields needed to triage drift (amounts, asset, timestamps, public addresses, intent IDs).
- **Read-only reconciliation.** Reconciliation jobs observe balances and states; they must not move funds or mutate wallet state. Any corrective action goes through the existing payout/settlement flows with their normal authorization.
- **Least privilege.** Only the coordinator role can view drift reports and triage alerts. Participants see only their own settlement summaries.
- **Retention.** Drift reports and triage logs are retained per the pilot's data-retention policy and purged on schedule; they are not shared outside the pilot operations team except as required for dispute escalation.

## 5. Dispute-Escalation Handoff

When drift or a reconciliation alert affects a trade that is under dispute:

1. The coordinator pauses automated corrective action for the affected payout intents (no manual settlement while the dispute is open).
2. The coordinator attaches the relevant drift report excerpt (minimized per Section 4) to the dispute record using the platform's existing dispute-escalation flow.
3. The dispute is handled by the mediator per the README's mediator responsibilities and escalation expectations.
4. Reconciliation for the affected trade resumes only after the dispute is resolved and the mediator's outcome is recorded.
5. The coordinator notes the escalation and resolution in the weekly drift report review.

Drift that does not affect a disputed trade is triaged normally and does not require escalation.

## 6. Operational Configuration

The cadence relies on the following existing configuration. Values shown are pilot defaults and may be adjusted by the coordinator with documentation.

| Setting | Default | Notes |
| --- | --- | --- |
| Daily sweep schedule | Daily, off-peak | Runs `dailyReconciliation.service.ts`. |
| Nightly treasury drift schedule | Nightly, off-peak | Runs `treasuryReconciliation.service.ts`. |
| Nightly stream reconciliation schedule | Nightly, off-peak | Runs `streamReconciliation.service.ts`. |
| `RECONCILIATION_WARNING_THRESHOLD_BPS` | Configured per pilot | Drift at or above this value raises a warning. |
| `RECONCILIATION_CRITICAL_THRESHOLD_BPS` | Configured per pilot | Drift at or above this value raises a critical alert and requires immediate triage. |
| Payout intent reconciliation | Per payout / on demand | Runs `payoutIntent.service.ts`; idempotency enforced. |
| Weekly drift report review | Weekly | Coordinator manual review and triage recording. |

Thresholds are expressed in basis points (bps) and must be set so that `RECONCILIATION_WARNING_THRESHOLD_BPS < RECONCILIATION_CRITICAL_THRESHOLD_BPS`. Changing thresholds requires coordinator sign-off and an entry in the operations log.

## 7. Pilot-Ready Checklist

Use this checklist to confirm participants can complete the workflow before and during the pilot:

- [ ] Reconciliation jobs are enabled and running on the documented cadence.
- [ ] `RECONCILIATION_WARNING_THRESHOLD_BPS` and `RECONCILIATION_CRITICAL_THRESHOLD_BPS` are configured and ordered correctly.
- [ ] A representative pilot scenario has been run end-to-end: a payout intent is created, reconciled, and confirmed settled exactly once.
- [ ] A simulated drift triggers a warning and a critical alert at the configured thresholds.
- [ ] Drift reports contain no secrets and no unnecessary PII (verified by review).
- [ ] Coordinator can view and triage alerts; participants can view only their own settlement summaries.
- [ ] Dispute-escalation handoff has been tested with a disputed trade affected by drift.
- [ ] Weekly drift report review and triage recording have been demonstrated.
- [ ] Participants have been briefed on reporting discrepancies without sharing wallet secrets.
- [ ] Operations log and retention policy are in place.

## 8. Regression Coverage

Behavior that must remain unchanged and is covered by existing tests:

- Payout intent idempotency in `payoutIntent.service.ts` (retries do not double-settle).
- Threshold comparison logic in `treasuryReconciliation.service.ts` (warning vs. critical classification).
- Ledger-vs-on-chain comparison in `dailyReconciliation.service.ts`.
- Stream accrual/settlement checks in `streamReconciliation.service.ts`.
- Authorization boundaries: participants cannot access drift reports or triage alerts.

Any change to the cadence, thresholds, or responsibilities in this document should be reflected in the corresponding service tests and the operations log.