# innov8

Agricultural escrow platform connecting smallholder farmers, buyers, and financiers through transparent, milestone-based settlement.

## Repository layout

- `backend/` — API service (Node.js/TypeScript)
- `.github/workflows/` — CI and deployment pipelines

## Setup

See `backend/README.md` for backend setup instructions.

## Container image promotion

Deployment pipelines promote **immutable image digests** (`sha256:...`) between
environments instead of mutable tags. Tags such as `latest` or `staging` are
convenience labels only and are never used to select what runs in an
environment.

### How it works

1. The build job publishes the image and records its digest
   (`docker buildx imagetools inspect` / `docker inspect --format '{{index .RepoDigests 0}}'`).
2. The digest is passed to downstream environments as a workflow input
   (`image_digest`), not a tag.
3. Each environment pulls by digest, e.g.
   `ghcr.io/<org>/innov8-backend@sha256:<digest>`.

### Configuration

- `IMAGE_DIGEST` — the `sha256:...` digest to deploy. Required for staging and
  production deploys; the workflow fails fast if it is missing or malformed.
- `IMAGE_REPOSITORY` — registry/repository path the digest belongs to.

Example (`.env.staging.example`):

```dotenv
IMAGE_REPOSITORY=ghcr.io/innov8/innov8-backend
IMAGE_DIGEST=sha256:0000000000000000000000000000000000000000000000000000000000000000
```

### Operational notes

- Digests are immutable: re-running a deploy with the same digest is safe and
  idempotent.
- To roll back, redeploy the previously recorded digest — do not retag.
- Promotion between environments must reuse the exact digest that passed the
  prior environment's checks; rebuilding produces a different digest and is not
  a valid promotion.
- Never commit real digests or registry credentials to the repository; supply
  them via CI secrets or environment configuration.

### 3. Fees

Fee = `escrowed_value * fee_rate`, rounded per the rules above. Fees are charged on the delivered value, not on the loss.

| Escrowed value | Fee rate | Fee |
| --- | --- | --- |
| 10,000 | 0.01 | 100 |
| 10,000 | 0.025 | 250 |
| 10,000 | 0.00 | 0 |

Edge cases:

- Fee rate outside `[0, 1]` is rejected as invalid configuration.
- A zero fee rate is valid and produces a zero fee.
- Fees are never charged on the loss portion of a partial delivery.
- Negative amounts are not expected in settlement output; if produced, they indicate a bug and must fail validation.
- Rounding must never cause the sum of payouts to exceed the escrowed value; any residual unit is assigned to the platform fee bucket, not duplicated.

### 4. Partial delivery outcomes

When only part of a delivery is fulfilled, the escrow splits into delivered value, loss, and fee.

Example: escrowed value `10,000`, delivered `6,000`, loss `4,000`, fee rate `0.01`.

| Bucket | Calculation | Amount |
| --- | --- | --- |
| Delivered value | given | 6,000 |
| Loss | given | 4,000 |
| Fee | 6,000 * 0.01 | 60 |
| Farmer payout | 6,000 - 60 | 5,940 |
| Buyer refund | 4,000 | 4,000 |

Edge cases:

- Delivered `0` (total loss): farmer payout `0`, fee `0`, buyer refund equals escrowed value.
- Delivered equals escrowed value (full delivery): loss `0`, fee charged on full value, buyer refund `0`.
- Delivered plus loss must equal escrowed value; any mismatch fails validation before settlement.
- Failure states (invalid inputs, mismatched totals, out-of-range fee rates) must reject the settlement and leave escrow unchanged; no partial payouts are emitted.

### 5. Failure states summary

| Condition | Outcome |
| --- | --- |
| Escrowed value `0` | Rejected |
| Loss > escrowed value | Rejected |
| Fee rate outside `[0, 1]` | Rejected |
| Delivered + loss != escrowed value | Rejected |
| Negative payout | Rejected |

Rejected settlements must not leak party identifiers or amounts in error messages beyond what the caller already supplied.

### Troubleshooting

- **Port already in use**: change `API_PORT`/`WEB_PORT` in your `.env` and restart the affected service.
- **Supabase keys missing**: re-run `supabase status` to print local keys.
- **Mobile cannot reach backend**: use the host LAN IP and confirm the firewall allows the API port.
- **Tracing warnings**: verify the collector is running at `OTEL_EXPORTER_OTLP_ENDPOINT`; absence of tracing does not affect functionality.

### Operational runbooks

- [Settlement reconciliation failures](docs/runbooks/settlement-reconciliation.md)
- [Frontend PR previews](docs/runbooks/frontend-preview.md)
- [Contract deployment dry run](docs/runbooks/contract-deploy-dry-run.md)
- [Staging test-data reset](docs/runbooks/staging-data-reset.md)

## Architecture ownership map

Each area of the platform has a named owner role and an escalation path. The canonical, up-to-date map lives in [`docs/OWNERSHIP.md`](docs/OWNERSHIP.md); this section is a summary so the map is discoverable from the main workflow.

| Area | Primary owner role | Backup | Escalation |
| --- | --- | --- | --- |
| Backend (`apps/api`) | Backend lead | Backend on-call | Security lead, then platform on-call |
| Frontend (`apps/web`) | Frontend lead | Frontend on-call | Security lead, then platform on-call |
| Mobile (`apps/mobile`) | Mobile lead | Mobile on-call | Security lead, then platform on-call |
| Smart contracts | Contracts lead | Contracts reviewer | Security lead, then platform on-call |

Escalation tiers:

1. **Primary owner** — first responder for changes, reviews, and incidents in the area.
2. **Backup / secondary** — takes over when the primary is unavailable.
3. **Security / on-call** — escalate security-sensitive issues (key handling, authorization, contract upgrades) to the security lead, and production incidents to the platform on-call.

- **Frontend Required Gate**: `npm ci`, `npm run lint`, `npm run build`, `npm test` in `frontend/`
- **Backend Required Gate**: `npm ci`, `npm run build`, `npm test` in `backend/`
- **Mobile Required Gate**: `npm ci`, `npm run type-check`, `npm run lint` in `mobile/`
- **Contracts Required Gate**: `cargo test` in `contracts/amana_escrow/`

Contact owners through the team's existing channels (issue tracker, team chat, and on-call rotation). Do not embed personal contact details, secrets, or PII in this repository; keep rosters in the private team directory and reference roles here.

To update the map, edit `docs/OWNERSHIP.md` and keep this summary table in sync. Ownership changes should be reviewed like any other documentation change.

## Release notes generation guide

Release notes are generated automatically from **reviewed and merged** pull requests. This section defines the changelog categories, how PR labels map to them, and which PRs are included or excluded so contributors can predict what ships in each release.

### Changelog categories

Every release note entry is grouped under one of the following categories, in this order:

| Category | Meaning | Typical PR label |
| --- | --- | --- |
| **Added** | New features or capabilities | `feature`, `enhancement` |
| **Changed** | Changes to existing behavior | `change`, `refactor` |
| **Fixed** | Bug fixes | `bug`, `fix` |
| **Security** | Security-relevant fixes or hardening | `security` |
| **Deprecated** | Features slated for removal | `deprecation` |
| **Removed** | Features or APIs removed | `removal` |

A PR is placed in the category matching its label. If a PR carries multiple category labels, it appears under each matching category. PRs without a recognized category label are grouped under **Changed** so nothing merged is silently dropped.

### Inclusion and exclusion rules

Included:

- Pull requests that are **merged** into the release branch and have passed review.
- PRs with a recognized category label (see table above).

Excluded:

- Open, draft, or closed-but-unmerged PRs.
- PRs labeled `skip-changelog` (for example, internal chores or CI-only changes).
- Automated dependency bumps labeled `dependencies` unless they also carry a category label.

### Automation workflow

1. Contributors label their PR with exactly one category label from the table above (plus `skip-changelog` when the change should not appear in release notes).
2. On merge to the release branch, the release automation collects merged PRs since the previous release tag.
3. Each PR is mapped to its category and rendered as a bullet with the PR title and number.
4. The generated notes are attached to the release draft for maintainer review before publishing.

### Configuration

- **Category labels**: the label names in the table above are the source of truth; renaming a label requires updating this guide and the release automation config together.
- **Exclusion label**: `skip-changelog` removes a merged PR from generated notes.
- **Release branch**: notes are generated from merges into the release branch; PRs merged only to feature branches are not included until they reach the release branch.

Keep this guide in sync with the release automation configuration whenever labels or inclusion rules change.

## Plain-language financial terms glossary

This glossary defines the trade and settlement terms used across the backend API, web
frontend, and mobile app. User-facing copy (settlement previews, status labels, onboarding
screens, and error messages) must use these terms consistently so farmers, buyers, and
cooperative coordinators see the same words for the same concept on every platform.

| Term | Plain-language meaning | Notes |
| --- | --- | --- |
| **Escrow** | Money held safely by innov8 until the trade is settled. | Never described as "locked funds" or "smart contract balance" in user-facing copy. |
| **Escrowed value** | The total amount the buyer paid into escrow for a trade. | Shown in the trade's currency (e.g. cNGN). |
| **Delivered value** | The value of goods the buyer confirmed as received. | Equals escrowed value on a full delivery. |
| **Loss** | The value of goods that were not delivered or were rejected. | `Delivered value + Loss = Escrowed value`. |
| **Fee** | The platform's settlement fee, charged on the delivered value only. | Never charged on the loss portion. |
| **Farmer payout** | What the farmer receives: delivered value minus fee. | Zero on a total loss. |
| **Buyer refund** | What the buyer gets back: the loss amount. | Zero on a full delivery. |
| **Settlement preview** | A read-only estimate of the payout, refund, and fee before settlement runs. | Does not move funds or change trade state. |
| **Trade status** | The current stage of a trade (e.g. funded, in transit, delivered, disputed, settled). | Must read identically on web and mobile. |
| **Loss ratio** | The agreed share of loss borne by each party when a delivery is partial. | Negotiated per trade. |
| **Coordinator** | A cooperative staff member who helps farmers use innov8. | Sees only their own cooperative's trades. |

Rules for user-facing wording:

- Use "fee", not "commission", "charge", or "spread".
- Use "payout" for money going to the farmer and "refund" for money going back to the buyer.
- Amounts are always shown with their currency and rounded per the settlement rules above.
- Error messages describe what went wrong in plain language and never include party
  identifiers, wallet addresses, or amounts beyond what the caller already supplied.

See [`docs/financial-terms-glossary.md`](docs/financial-terms-glossary.md) for the full
review record, including the intended users, inputs, and measurable outcome of the review.

## Settlement preview usability test

The settlement preview is validated with farmers, buyers, and cooperative coordinators
before release. The test plan, participant profile, tasks, and recorded results live in
[`docs/settlement-preview-usability-test.md`](docs/settlement-preview-usability-test.md).

Summary of what is validated:

- **Intended users:** smallholder farmers, buyers, and cooperative coordinators.
- **Inputs:** representative trade lifecycle cases (full delivery, partial delivery, total
  loss, disputed trade) using the same domain rules as the settlement engine.
- **Measurable outcome:** at least 90% of participants correctly explain their payout or
  refund and the fee after viewing the preview, with no participant able to see another
  party's personal data.
- **Failure scenarios covered:** invalid inputs, mismatched totals, out-of-range fee rates,
  and offline/unavailable preview all show a plain-language message and leave escrow
  unchanged.

## Cross-platform trade status parity

Trade status labels and transitions must be identical on the backend API, web frontend,
and mobile app. The canonical status list and the parity check procedure are documented in
[`docs/trade-status-parity.md`](docs/trade-status-parity.md).

- The backend is the source of truth for trade status; clients render the status returned
  by the API and never derive or rename it locally.
- Each platform maps every API status to a plain-language label from the glossary above.
- Parity checks compare the status set and labels across platforms in CI; a mismatch fails
  the check.
- Unknown or unexpected statuses are shown as a neutral "Status unavailable" message rather
  than a raw enum value.

## Guided access for new cooperative coordinators

New cooperative coordinators get a short guided setup that walks them through connecting a
wallet, confirming their cooperative, and viewing their first trade. The guide is
documented in [`docs/coordinator-onboarding.md`](docs/coordinator-onboarding.md) and is
implemented per platform:

- **Backend:** onboarding endpoints report progress and required steps; they never return
  wallet secrets or other members' personal data.
- **Web:** `frontend/README.md` describes the onboarding screens and configuration.
- **Mobile:** `mobile/README.md` describes the onboarding flow and offline behavior.

Coordinator onboarding is limited to the coordinator's own cooperative. Requests for
another cooperative's onboarding state are rejected with a generic authorization error.

## Mobile network state action guards

The mobile app must not silently fail or queue unsupported work while the device is offline.

- Network-dependent actions (submitting escrow transactions, syncing, uploading evidence) are **disabled** while offline and surface an inline explanation to the user.
- Only actions explicitly marked as offline-queueable are queued; all other actions are blocked with a clear message until connectivity returns.
- When connectivity is restored, queued work is flushed and any failures are reported without leaking secrets or PII.

---

## 🤝 Pilot Cooperative Onboarding Guide

This guide walks a regional agricultural cooperative through joining the innov8 pilot program. It covers eligibility, environment setup, wallet setup, funding, support, and graduation. It is documentation only and does not change application, contract, or configuration behavior.

### 1. Eligibility

A cooperative is eligible for the pilot when it meets all of the following:

- Registered cooperative or farmer group with an active membership roster.
- At least one designated pilot coordinator who can operate the frontend and mobile apps.
- Buyers and sellers who can complete trades in cNGN/stablecoins on Stellar.
- Agreement to the platform's 1% settlement fee and the negotiable `Loss_Ratio` model.
- A named point of contact for support and dispute escalation.

Coordinators should confirm eligibility with the innov8 team before provisioning wallets or funding accounts.

### 2. Environment

Pilot participants use the standard stack described above. Recommended setup:

- **Frontend:** `frontend/` running against the pilot backend endpoint.
- **Mobile:** `mobile/` for field coordinators and drivers.
- **Backend:** managed by the innov8 team; cooperatives do not run their own backend in the pilot.
- **Contracts:** deployed by the innov8 team on the pilot network; cooperatives do not deploy contracts.

Once the environment and wallet are ready, follow the [Cooperative Account Activation Runbook](#4-cooperative-account-activation-runbook-pilot) to activate accounts.

Copy the relevant `.env.example` files as described in the setup sections above. Never commit `.env` files, seed phrases, or private keys. Report suspected secret exposure per [SECURITY.md](./SECURITY.md).

### 3. Wallet Setup

> Activation steps that follow wallet setup are in the [Cooperative Account Activation Runbook](#4-cooperative-account-activation-runbook-pilot).

1. Install [Freighter](https://www.freighter.app/) or use [Albedo](https://albedo.link/).
2. Create a dedicated wallet per cooperative entity (not a personal wallet).
3. Back up the recovery phrase offline and store it in a secure, access-controlled location.
4. Connect the wallet to the pilot frontend and confirm the public address is displayed correctly.
5. Register the wallet address with the innov8 pilot coordinator so it can be allowlisted for the pilot.

Do not share recovery phrases with anyone, including innov8 staff. Support will never ask for a recovery phrase or private key.

For step-by-step testnet wallet creation, funding, network selection, and reset procedures, see the [Stellar Testnet Pilot Wallet Guide](./docs/stellar-testnet-pilot-wallet.md).

### 4. Pilot Connectivity Readiness Assessment

Before a cooperative starts trading in the pilot, the coordinator completes a connectivity readiness assessment so that every participant can reach the pilot services and complete a trade end to end. This assessment is documentation and verification only; it does not change application, contract, or configuration behavior.

#### Responsibilities

| Role | Responsibilities |
| --- | --- |
| **Pilot coordinator** | Confirms the participant roster, verifies each participant's device and network access, runs the checklist below with at least one representative participant, and reports the outcome to the innov8 team. |
| **Participant (buyer, seller, driver)** | Installs the mobile app or opens the pilot frontend, connects their own wallet, confirms they can see their public address, and reports any connectivity problem to the coordinator. |
| **innov8 team** | Provides the pilot endpoints and support channel, confirms wallet allowlisting, and investigates failures escalated by the coordinator. |

#### Safeguards

- **Wallet safety:** Participants connect their own wallet and confirm only the public address. The assessment never asks for a recovery phrase, private key, or wallet password; support will never request them either (see [Wallet Setup](#3-wallet-setup)).
- **Privacy and data minimization:** The assessment records only the cooperative name, participant role, device type, and pass/fail per checklist item. Do not collect or share phone numbers, addresses, ID documents, or other personal data beyond what the participant already supplied to the cooperative.
- **Dispute escalation:** Connectivity problems that block a trade are reported to the coordinator, who escalates to the innov8 team using the trade identifier and a description of the failure only — never secrets or full personal contact details (see [Mediator Decision-Making Guide](#️-mediator-decision-making-guide) §3).

#### Pilot-ready checklist

A cooperative is connectivity-ready when every item passes for at least one representative participant per role:

- [ ] Participant can open the pilot frontend or mobile app and sign in.
- [ ] Participant can connect their own wallet and see the expected public address.
- [ ] Participant can load the trade list and open a trade in the pilot environment.
- [ ] Participant can submit a test action (for example, a milestone update) and see it confirmed.
- [ ] Mobile participants confirm offline behavior: network-dependent actions are disabled with an inline explanation, and queued work flushes when connectivity returns (see [Mobile network state action guards](#mobile-network-state-action-guards)).
- [ ] Participant knows how to reach the coordinator for support and how disputes are escalated.
- [ ] Coordinator has recorded the results and shared them with the innov8 team through the agreed support channel.

#### Completion point

The assessment is **complete** when the coordinator has confirmed every checklist item for each participant role, recorded the results without secrets or unnecessary personal data, and notified the innov8 team. Until then, the cooperative should not begin live pilot trades. Re-run the assessment when a participant changes device or network, or when the pilot endpoints change.

#### User-facing behavior and operational configuration

- **User-facing behavior:** Participants see the standard sign-in, wallet connection, and trade screens; there is no separate assessment mode in the app. Connectivity failures surface as inline messages, and offline-blocked actions explain why they are disabled.
- **Operational configuration:** The coordinator uses the pilot endpoints and `.env` values supplied by the innov8 team (see [Environment](#2-environment)). No additional configuration is required for the assessment, and no secrets are stored in the assessment record.

---

## 📤 Cooperative Exit and Data Export Workflow

This workflow describes how a cooperative leaves the pilot and receives an export of its data. It is documentation only and does not change application, contract, or configuration behavior.

### 1. Responsibilities

| Role | Responsibilities |
| --- | --- |
| **Pilot coordinator** | Submits the exit request on behalf of the cooperative, confirms the participant roster to be removed, and receives the export through the agreed secure channel. |
| **innov8 team** | Verifies the request, confirms there are no open disputes or unsettled escrows, produces the export, and revokes pilot access after delivery. |
| **Participants** | Stop initiating new trades once the exit is confirmed and confirm they have retrieved any records they need. |

### 2. Prerequisites and safeguards

- **Open disputes and escrows:** A cooperative cannot exit while it has open disputes or unsettled escrows. Those must be resolved through the existing dispute workflow first (see [Mediator Decision-Making Guide](#️-mediator-decision-making-guide)); funds remain governed by the smart contract settlement rules.
- **Authorization:** Only the designated pilot coordinator may request an exit. The innov8 team verifies the request against the coordinator on record before producing any export; requests from other parties are declined.
- **Data minimization:** The export contains only the cooperative's own trade records, settlement history, and participant roles. It excludes wallet recovery material, private keys, credentials, and other cooperatives' data. Personal data is limited to what the cooperative already supplied.
- **Wallet safety:** The export never includes recovery phrases or private keys. Participants should move any remaining funds out of the pilot wallet themselves before access is revoked; the innov8 team will not ask for wallet secrets.
- **Privacy:** Exports are delivered through an access-controlled channel to the coordinator only, and are not posted in issue trackers, chat, or escalation channels. Report suspected exposure per [SECURITY.md](./SECURITY.md).

### 3. How to request and receive an export

1. The coordinator confirms there are no open disputes or unsettled escrows and that participants have stopped new trades.
2. The coordinator submits the exit request to the innov8 team through the agreed support channel, stating the cooperative name and the coordinator role on record — no secrets or unnecessary personal data.
3. The innov8 team verifies the request, produces the export, and delivers it through the access-controlled channel.
4. The coordinator confirms receipt and distributes records to participants as needed.
5. The innov8 team revokes pilot access for the cooperative's participants and wallets.

### 4. Completion point

The workflow is **complete** when the coordinator has confirmed receipt of the export, the innov8 team has revoked pilot access, and no open disputes or unsettled escrows remain for the cooperative. Until all three are true, the cooperative is still considered active in the pilot.

### 5. Failure states

- **Open dispute or unsettled escrow:** The exit is paused until the dispute is resolved; the coordinator is told which trade is blocking.
- **Unverified request:** The export is not produced; the innov8 team confirms the coordinator on record through the agreed channel.
- **Delivery failure:** The innov8 team re-sends through the access-controlled channel; exports are never attached to public issues or chat.
- **Suspected data exposure:** Follow [SECURITY.md](./SECURITY.md) and escalate immediately.

### 4. Cooperative Account Activation Runbook (Pilot)

This runbook covers activating a cooperative's accounts once eligibility has been confirmed in §1 and the wallet has been set up in §3. It is documentation only: it does not change application, contract, or configuration behavior. Wallet safety rules from §3, privacy expectations from the [Mediator Decision-Making Guide](#️-mediator-decision-making-guide), and escalation paths from the [Architecture ownership map](#architecture-ownership-map) apply throughout.

#### 4.1 Activation completion point

Activation is **complete** when all of the following are true:

1. The coordinator has confirmed the cooperative's wallet address is allowlisted for the pilot.
2. The participant has connected that wallet to the pilot frontend (or mobile app) and sees the pilot dashboard.
3. The dashboard shows **no pending activation tasks** for the participant.

Until all three are true, the account is considered *in activation* and support should treat it as such.

#### 4.2 Coordinator responsibilities

- Verify eligibility (§1) with the innov8 team before provisioning anything.
- Provision and allowlist the cooperative's dedicated wallet address (§3, step 5).
- Confirm the pilot backend, frontend, and mobile endpoints (§2) are the ones participants will use.
- Record a single named point of contact for support and dispute escalation.
- **Never** request, collect, or store recovery phrases or private keys — from participants or anyone else.
- Escalate disputes and conflicts of interest per the [Mediator Decision-Making Guide](#️-mediator-decision-making-guide); do not attempt to resolve them informally.
- Collect only the minimum participant details needed to activate the account (see §4.4).

#### 4.3 Participant responsibilities

- Create a dedicated cooperative wallet (not a personal wallet) and back up the recovery phrase offline (§3).
- Connect the wallet to the pilot frontend and confirm the public address shown matches the allowlisted address.
- Complete the profile using **only the required fields**; optional fields may be left blank.
- Report issues through the named point of contact or the team's existing channels — never by sharing secrets or unnecessary personal data.

#### 4.4 Privacy and data minimization

- Activation requests only the fields the platform requires to operate the account. Do not send recovery phrases, private keys, ID documents, or full contact details through chat, email, or issue trackers.
- Share only the trade identifier, dispute state, and evidence references when escalating, as described in the Mediator Decision-Making Guide.
- Report suspected secret exposure or data leaks per [SECURITY.md](./SECURITY.md).

#### 4.5 User-facing behavior and operational configuration

- **Pilot endpoints:** participants use the pilot backend endpoint configured for the frontend and mobile builds; cooperatives do not run their own backend or deploy contracts (§2).
- **Feature flags:** pilot-only capabilities are enabled through the existing environment configuration; no new flags are introduced by this runbook. Follow the `.env.example` files referenced in the setup sections.
- **Support contact:** the coordinator's named point of contact is the first line for activation questions; security issues go through [SECURITY.md](./SECURITY.md), and disputes follow the Mediator Decision-Making Guide.
- **No behavior change:** this runbook documents an operational process only. Application, contract, and configuration behavior is unchanged.

#### 4.6 Pilot-ready activation checklist

- [ ] Eligibility confirmed with the innov8 team (§1).
- [ ] Dedicated cooperative wallet created and recovery phrase backed up offline (§3).
- [ ] Wallet address registered and allowlisted by the coordinator.
- [ ] Pilot backend, frontend, and mobile endpoints confirmed (§2).
- [ ] Named point of contact recorded for support and escalation.
- [ ] Participant connected the wallet and sees the pilot dashboard.
- [ ] Dashboard shows no pending activation tasks.
- [ ] No recovery phrase, private key, or unnecessary personal data was requested or shared during activation.

#### 4.7 Representative scenario test

Use this scenario to confirm a participant can complete activation end to end:

1. A pilot coordinator confirms a cooperative meets the eligibility criteria and records a point of contact.
2. The participant creates a dedicated cooperative wallet, backs up the recovery phrase offline, and shares **only the public address** with the coordinator.
3. The coordinator allowlists the address and confirms the pilot endpoints.
4. The participant connects the wallet, completes the profile with only the required fields, and lands on the pilot dashboard with no pending activation tasks.
5. **Pass criteria:** activation is complete per §4.1, and at no point was a recovery phrase, private key, or unnecessary personal data requested or shared. If any step fails, the participant reports it to the point of contact rather than retrying with altered parameters.

---

## 🧭 Pilot Operations Runbooks

These runbooks operationalize the [Pilot Cooperative Onboarding Guide](#-pilot-cooperative-onboarding-guide) for the first pilot cohort. They are documentation only and do not change application, contract, or configuration behavior. Eligibility rules live in the onboarding guide above; the runbooks below assume a cooperative has already been confirmed eligible and cross-reference those rules rather than restating them.

Every runbook follows the same safeguards defined elsewhere in this README:

- **Wallet safety:** participants use a dedicated cooperative wallet per the onboarding guide's Wallet Setup section. No runbook, coordinator, or innov8 staff member ever asks for a recovery phrase or private key.
- **Privacy and data minimization:** collect only what the workflow needs (trade identifier, state, evidence references). Do not record personal contact details, wallet recovery material, or unrelated trade data in shared notes or escalation channels.
- **Dispute escalation:** unresolved issues follow the [Mediator Decision-Making Guide](#️-mediator-decision-making-guide) escalation rules and are raised through the team's existing channels, never with secrets or PII attached.

### 1. First Funded Trade Facilitator Checklist

[`docs/pilot/first-funded-trade-checklist.md`](./docs/pilot/first-funded-trade-checklist.md)

- **Coordinator responsibilities:** confirm the cooperative is eligible and wallets are allowlisted (onboarding guide §1–§3), walk the buyer and seller through one small-value trade, and verify the escrow is funded before delivery starts.
- **Participant responsibilities:** connect their own wallets, confirm the trade terms and `Loss_Ratio`, and submit delivery evidence through the normal workflow.
- **Completion point:** the trade reaches settled state and both parties see the payout/refund breakdown in the app.
- **Safeguards:** the checklist never requests seed phrases; it records only trade IDs and status; any funding or settlement failure is escalated rather than retried with altered parameters.

### 2. Farmer and Buyer Role Training Session

[`docs/pilot/farmer-buyer-role-training.md`](./docs/pilot/farmer-buyer-role-training.md)

- **Coordinator responsibilities:** schedule and run the session, demonstrate wallet connection and evidence upload on testnet, and confirm each participant can complete a dry-run trade.
- **Participant responsibilities:** attend with their own device, connect their cooperative wallet, and complete the dry-run steps for their role (buyer funds escrow; farmer delivers and uploads evidence).
- **Completion point:** each participant completes one dry-run trade end to end and can explain what happens on dispute.
- **Safeguards:** training uses testnet only and placeholder data; participants are told support will never ask for recovery phrases; dispute questions are routed to the mediator guide's escalation path.

### 3. Regional Produce Onboarding Template

[`docs/pilot/regional-produce-onboarding-template.md`](./docs/pilot/regional-produce-onboarding-template.md)

- **Coordinator responsibilities:** fill in the regional template (produce categories, typical trade sizes, delivery milestones, named support contact role) and submit it to the innov8 team for review.
- **Participant responsibilities:** confirm the produce details and delivery milestones that apply to their trades, and identify who will act as mediator for the region.
- **Completion point:** the innov8 team accepts the completed template and the region is enabled for pilot trades.
- **Safeguards:** the template collects operational details only — no member rosters with personal data, no wallet secrets; mediator conflicts are handled per the mediator guide's conflict rules.

### 4. Pilot Settlement Reconciliation Cadence

[`docs/pilot/settlement-reconciliation-cadence.md`](./docs/pilot/settlement-reconciliation-cadence.md)

- **Coordinator responsibilities:** run the scheduled reconciliation (daily during active trades, weekly otherwise), compare on-chain settlements against the app's trade records, and report discrepancies to the innov8 team.
- **Participant responsibilities:** review their own settlement summary when asked and flag anything that does not match their records.
- **Completion point:** each reconciliation cycle is signed off with zero unexplained discrepancies, or open items are escalated with a trade ID.
- **Safeguards:** reconciliation uses public addresses and trade IDs only; discrepancies are escalated through the team channels without attaching keys, recovery phrases, or personal data; failed settlements are escalated, never manually retried.

### 4. Trading guides

- [Cooperative membership and role model](./docs/cooperative-membership-role-model.md)
- [Buyer offer and counteroffer workflow](./docs/buyer-offer-counteroffer-workflow.md)
- [Multi-milestone trade lifecycle](./docs/multi-milestone-trade-lifecycle.md)

---

## ⚖️ Mediator Decision-Making Guide

This guide describes how mediators review disputes, handle conflicts of interest, escalate, and protect privacy. It is documentation only and does not change application, contract, or configuration behavior. Mediators act on the existing dispute workflow in the Mediator dashboard; the smart contract enforces the final settlement distribution.

### 1. Evidence Review

When a dispute is opened, the buyer and seller may submit evidence (for example, Proof-of-Delivery video stored on IPFS, driver manifest logs, and trade metadata). Mediators should:

- Confirm the trade is in the `Dispute` state and that the agreed `Loss_Ratio` is visible before reviewing evidence.
- Review all submitted evidence for both parties, not just the first submission.
- Verify that video evidence hashes match the IPFS references recorded for the trade; treat unverifiable or mismatched evidence as unconfirmed.
- Cross-check the driver manifest (driver name, phone, vehicle) against the trade record.
- Record the evidence considered and the reasoning in the dispute notes so the decision is auditable.
- Give both parties a reasonable window to respond before deciding; do not decide on one-sided evidence unless a party fails to respond within the stated window.

### 2. Conflict Handling

- A mediator must decline any dispute where they have a personal, financial, or family relationship with either party, the driver, or the goods involved.
- A mediator must not mediate a dispute for a trade they initiated, funded, or are otherwise party to.
- If a conflict is discovered after review begins, the mediator must stop, disclose the conflict to the innov8 team, and hand the dispute to another mediator.
- Mediators must not accept gifts, payments, or favors from either party in exchange for a favorable outcome.
- Decisions must be based only on the evidence and the agreed `Loss_Ratio`, not on the parties' reputation scores alone.

### 3. Escalation

Escalate a dispute to the innov8 team when any of the following applies:

- Evidence is missing, contradictory, or cannot be verified against IPFS references.
- The parties allege fraud, theft, or threats, or the situation appears unsafe.
- The dispute involves amounts or patterns that suggest abuse of the pilot.
- A conflict of interest cannot be resolved by reassignment.
- A technical failure (for example, an unreadable video or a failed settlement transaction) blocks a decision.

When escalating, share only the trade identifier, the dispute state, and the evidence references needed to act. Do not paste recovery phrases, private keys, or full personal contact details into escalation channels.

### 4. Privacy Expectations

- Access evidence only for disputes assigned to you; do not browse unrelated trades.
- Do not download, copy, or redistribute evidence outside the dispute workflow.
- Do not share parties' personal data (names, phone numbers, addresses, wallet recovery material) with third parties.
- Redact personal data from dispute notes and escalation messages where it is not needed to decide the dispute.
- Report any suspected data exposure or secret leak per [SECURITY.md](./SECURITY.md).

### 5. Failure States

- If evidence cannot be loaded, do not guess the outcome; escalate and leave the dispute open.
- If a settlement transaction fails, do not retry with altered parameters; escalate so the innov8 team can investigate.
- If a party stops responding, document the attempts and the response window before deciding.

---

- [Security Policy](./SECURITY.md) — privately report vulnerabilities through GitHub's private vulnerability reporting.
- [Threat Model](./docs/threat-model.md) — reviewed quarterly and on trigger events; see §8 for cadence/ownership and `docs/threat-model-review-checklist.md` for the reviewer checklist.
- [Secrets Policy & Rotation](./docs/secrets-policy.md) — secrets inventory (owner, location, max-age), rotation automation, and verification. Rotation reminders
- [Pilot Incident Communication Templates](./docs/pilot-incident-communication-templates.md) — severity/trigger levels, coordinator and participant responsibilities, completion criteria, and the pilot-ready checklist.
- [Settlement Funnel Metric Definitions](./docs/settlement-funnel-metrics.md) — canonical definitions for trade and settlement funnel stages, inputs, and privacy-safe aggregation.
- [Cohort Feedback Follow-Up Tracker](./docs/pilot-cohort-feedback-tracker.md) — how pilot feedback is captured, assigned, followed up, and closed out.

---

- [Security Policy](./SECURITY.md) — privately report vulnerabilities through GitHub's private vulnerability reporting.
- [Threat Model](./docs/threat-model.md) — reviewed quarterly and on trigger events; see §8 for cadence/ownership and `docs/threat-model-review-checklist.md` for the reviewer checklist.
- [Secrets Policy & Rotation](./docs/secrets-policy.md) — secrets inventory (owner, location, max-age), rotation automation, and verification. Rotation reminders

### Security Disclosure Triage SLA

Vulnerability reports are handled under the timelines below. All times are measured from the moment a report is received through GitHub's private vulnerability reporting channel described in [SECURITY.md](./SECURITY.md). Reports are triaged by the security maintainers on rotation; the reporter is kept informed at each stage.

### Cooperative and trade guides

- [Cooperative Financial Reconciliation Runbook](./docs/runbooks/cooperative-financial-reconciliation.md)
- [Supported Produce Quantity Units and Conversions](./docs/produce-quantity-units.md)
- [Cooperative Wallet Custody Responsibilities](./docs/cooperative-wallet-custody.md)
- [Trade Status Lifecycle Reference](./docs/trade-status-lifecycle.md)

### Issue triage and contribution workflow

See the [Contributor Issue Triage Guide](./docs/contributor-issue-triage.md)
for issue labels, area ownership, severity and response targets, and the
stale-issue policy before claiming or triaging an issue.

### Workflow guides

- [API Examples: Multi-Milestone Trades](./docs/multi-milestone-trades-api.md)
- [Mobile Field Workflow Setup](./docs/mobile-field-workflow.md)
- [Accessibility Support Statement](./docs/accessibility.md)
- [Data Retention Schedule: Trade Records](./docs/trade-data-retention.md)

### Admin route development

#### Severity tiers and SLA targets

| Tier | Definition (examples) | Acknowledgement | Initial response / triage | Remediation target | Public disclosure |
| --- | --- | --- | --- | --- | --- |
| **Critical** | Loss of escrowed funds, contract authorization bypass, private key or secret exposure | ≤ 24 hours | ≤ 48 hours | ≤ 7 days | Coordinated, ≤ 7 days after fix ships |
| **High** | Privilege escalation, replay of settlement/webhook events, PII exposure | ≤ 48 hours | ≤ 3 business days | ≤ 14 days | Coordinated, ≤ 14 days after fix ships |
| **Medium** | Denial of service, information disclosure without PII, misconfiguration | ≤ 3 business days | ≤ 5 business days | ≤ 30 days | Coordinated, ≤ 30 days after fix ships |
| **Low** | Hardening, defense-in-depth, documentation gaps | ≤ 5 business days | ≤ 10 business days | Next scheduled release | Coordinated with the reporter |

- **Acknowledgement** confirms receipt and assigns a tracking ID; it does not imply a confirmed severity.
- **Initial response / triage** includes a severity assessment, affected components, and a remediation plan.
- **Remediation target** is the goal for a fix merged to `main`; complex fixes may be re-scoped with the reporter and documented in the advisory.
- **Public disclosure** is coordinated with the reporter and published as a GitHub Security Advisory once a fix is available. Reporters may request earlier disclosure; we will not publish before a fix or mitigation is available unless the reporter and maintainers agree.

#### Edge cases and failure states

- **Disputed severity:** If the reporter and maintainers disagree on severity, the higher tier's acknowledgement and response targets apply until consensus is reached. The rationale is recorded in the advisory.
- **Incomplete reports:** Reports missing reproduction steps or affected versions are acknowledged within the tier target and the reporter is asked for the missing details. The triage clock pauses while awaiting the reporter; if no response is received within 14 days, the report is closed as `needs-info` and may be reopened.
- **Third-party dependencies:** Issues in upstream dependencies (Stellar/Soroban, Next.js, Supabase, Pinata, etc.) are triaged by us, then reported upstream. Our remediation target covers applying the upstream fix or a documented mitigation; disclosure follows the upstream advisory timeline.
- **Actively exploited issues:** Any report indicating active exploitation is escalated to Critical regardless of initial tier, and mitigation is prioritized over the standard remediation target.
- **No PII or secrets in reports:** Do not include private keys, credentials, or personal data in reports or advisories. Redact sensitive values and share them only through the private reporting channel.

#### Tracking and verification

- Each report is tracked as a private security advisory with the assigned tier and due dates.
- SLA adherence is reviewed at each security maintainer rotation handoff; breaches are recorded with a root-cause note.
- Fixes ship with regression tests covering the reported failure path before the advisory is published.

See the mobile stack documentation for the list of supported offline-queueable actions.

---

## 🚨 Pilot Incident Communication Templates

This section defines how pilot coordinators and participants communicate during an incident. It is documentation only and does not change application, contract, or configuration behavior. The templates themselves live in [`docs/pilot-incident-communication-templates.md`](./docs/pilot-incident-communication-templates.md).

### Severity and trigger levels

| Level | Trigger examples | Coordinator response |
| --- | --- | --- |
| **P1 — Critical** | Suspected loss of escrowed funds, wallet/key compromise, settlement transaction failing for all trades | Acknowledge within 1 hour; notify innov8 on-call immediately; update every 2 hours until resolved |
| **P2 — High** | Single trade stuck in `Dispute`, evidence upload failing, repeated login failures for a cohort | Acknowledge within 4 business hours; update daily until resolved |
| **P3 — Medium** | Incorrect status display, slow sync, non-blocking UI error | Acknowledge within 1 business day; update every 2 business days |
| **P4 — Low** | Questions, documentation gaps, cosmetic issues | Acknowledge within 3 business days; fold into the cohort feedback tracker |

### Coordinator responsibilities

- **Triage:** classify the report using the levels above, record the trade identifier and current trade state, and confirm whether the issue is a known failure state (see the settlement failure states and mediator failure states above).
- **Communication cadence:** send the first acknowledgement using the matching template, then send updates at the cadence for the level. Use the existing notification templates and delivery policy rather than writing ad-hoc messages; do not duplicate delivery logic.
- **Escalation:** escalate P1 and P2 incidents to the innov8 team through the existing escalation path in the ownership map. Escalate disputes per the Mediator Decision-Making Guide. Follow the pilot feedback SLA helpers for response targets rather than restating them here.
- **Closure:** close an incident only when the completion criteria below are met, then send the closure template and link the incident to the cohort feedback follow-up tracker.

### Participant responsibilities

- **Reporting:** report incidents through the agreed support channel with the trade identifier, the observed state, and the time it occurred.
- **Evidence:** attach only what is needed to reproduce or decide the issue (for example, a screenshot or the IPFS evidence reference). Do not attach full personal contact details.
- **Wallet safety:** never share recovery phrases, private keys, or wallet passwords with anyone, including innov8 staff. Support will never ask for them.
- **Privacy:** follow the privacy expectations in the Mediator Decision-Making Guide and report suspected data exposure per [SECURITY.md](./SECURITY.md).

Templates must never request secrets (recovery phrases, private keys, credentials) or unnecessary personal data. If a template appears to ask for them, stop and report it.

### Completion criteria

An incident is complete when all of the following hold:

1. The root cause is identified or the incident is explicitly handed to the innov8 team with a tracking reference.
2. Affected trades are back in a valid state, or the affected parties have been told what happens next.
3. The closure message has been sent using the closure template.
4. Any follow-up action is recorded in the cohort feedback follow-up tracker with an owner and due date.

### Pilot-ready checklist

- [ ] Coordinator can classify a report into P1–P4 using the table above.
- [ ] Coordinator can send the acknowledgement, update, and closure templates through the existing notification delivery path.
- [ ] Coordinator knows the escalation path for P1/P2 incidents and for disputes.
- [ ] Participant knows what to include in a report and what never to share (recovery phrases, private keys, unnecessary personal data).
- [ ] A representative scenario (for example, a stuck dispute or a failed settlement) has been walked through end to end and closed using the completion criteria.
- [ ] Follow-up actions are tracked in the cohort feedback follow-up tracker.

### Related pilot documentation

- [Pilot Incident Communication Templates](./docs/pilot-incident-communication-templates.md) — the message templates and severity matrix.
- [Settlement Funnel Metric Definitions](./docs/settlement-funnel-metrics.md) — how trade and settlement stages are defined and measured for pilot reporting.
- [Cohort Feedback Follow-Up Tracker](./docs/pilot-cohort-feedback-tracker.md) — where feedback and incident follow-ups are assigned and closed.

---

## 🧭 Pilot Workflows

This section documents the four operational workflows that pilot cooperatives run during onboarding and throughout the pilot. They are documentation and operational guidance only: they do not change application, contract, or configuration behavior, and they reuse the existing wallet, privacy, and dispute-escalation safeguards described above (see [Pilot Cooperative Onboarding Guide](#-pilot-cooperative-onboarding-guide) and [Mediator Decision-Making Guide](#️-mediator-decision-making-guide)).

### Shared safeguards (apply to every pilot workflow)

- **Wallet safety:** Never request, record, or transmit recovery phrases, private keys, or wallet signing material. Workflows only ever reference a cooperative's **public** wallet address (already allowlisted per the onboarding guide).
- **Data minimization:** Collect only the minimum non-secret fields listed for each workflow. Do not collect personal phone numbers, home addresses, government IDs, or financial account details in these records.
- **Privacy:** Store workflow records in the pilot workspace visible only to the pilot coordinator and the innov8 team. Do not paste records into public channels or issues. Report suspected exposure per [SECURITY.md](./SECURITY.md).
- **Dispute escalation:** Any dispute raised during a workflow follows the [Mediator Decision-Making Guide](#️-mediator-decision-making-guide) escalation path. Workflow records never replace the dispute process.
- **Authorization:** Only users on the pilot coordinator allowlist (or the innov8 team) may create, edit, or acknowledge workflow records. Participants may only view and acknowledge records that concern them.

### Operational configuration

The pilot workflows are gated by the following configuration. Values are supplied via environment configuration or CI/deployment secrets — never committed to the repository.

| Setting | Purpose | Notes |
| --- | --- | --- |
| `PILOT_WORKFLOWS_ENABLED` | Feature flag enabling the pilot workflow screens and endpoints | Default `false`; set `true` only in pilot environments |
| `PILOT_COORDINATOR_ALLOWLIST` | Comma-separated list of coordinator account identifiers permitted to create/edit workflow records | Keep in private config; do not commit real identifiers |
| `PILOT_MEDIATOR_ALLOWLIST` | Comma-separated list of mediator account identifiers permitted to view escalation contacts | Mirrors the existing mediator allowlist; keep in private config |
| `PILOT_ESCALATION_CHANNEL` | Reference to the private escalation channel (e.g. a team-chat channel name) | Name only — never embed personal contact details or secrets |
| `PILOT_SUPPORT_CONTACT_ROLE` | Role name used for support contact (e.g. `pilot-support`) | Resolved through the private team directory, not stored here |

If `PILOT_WORKFLOWS_ENABLED` is `false`, the workflow screens are hidden and the endpoints return `404`; existing behavior is unchanged.

---

### 1. Participant consent collection workflow

**Purpose:** Record that each participating cooperative member has acknowledged the pilot terms before trading.

**Responsibilities**

- **Coordinator:** Creates the consent record for each participant, confirms the participant has read the onboarding guide and wallet-safety rules, and records the participant's acknowledgement. The coordinator must not sign on a participant's behalf.
- **Participant:** Reads the consent summary, confirms they understand the 1% fee, `Loss_Ratio` model, wallet-safety rules (never share recovery phrases), and privacy expectations, then acknowledges.

**Minimal data collected**

- Participant display name (as shown in the cooperative roster)
- Cooperative public wallet address (already allowlisted)
- Consent version identifier (e.g. the onboarding guide revision)
- Acknowledgement timestamp and acknowledging account identifier

No recovery phrases, private keys, phone numbers, or addresses are collected.

**Completion point:** The workflow is complete when the consent record is **recorded by the coordinator and acknowledged by the participant**. A record with only one of the two is incomplete and the participant cannot be marked as consented.

**Safeguards:** Wallet safety, data minimization, privacy, and dispute escalation follow the shared safeguards above. If a participant disputes the consent record, escalate per the Mediator guide rather than editing history.

**Pilot-ready checklist**

- [ ] `PILOT_WORKFLOWS_ENABLED=true` in the pilot environment
- [ ] Coordinator is on `PILOT_COORDINATOR_ALLOWLIST`
- [ ] Consent version identifier matches the current onboarding guide revision
- [ ] Representative participant completes record → acknowledgement end to end
- [ ] Record contains no secrets or unnecessary personal data
- [ ] Non-allowlisted users cannot create or edit consent records

---

### 2. Pilot coordinator handover checklist

**Purpose:** Transfer pilot coordinator responsibilities from an outgoing coordinator to an incoming coordinator without losing operational continuity.

**Responsibilities**

- **Outgoing coordinator:** Completes the handover checklist, confirms which responsibilities are being transferred (consent records, payout confirmations, escalation contacts, support contact), and acknowledges the transfer.
- **Incoming coordinator:** Reviews the checklist, confirms access to the pilot workspace and allowlist membership, and acknowledges acceptance.
- **innov8 team:** Updates `PILOT_COORDINATOR_ALLOWLIST` to add the incoming coordinator and remove the outgoing one once the handover is acknowledged.

**Minimal data collected**

- Outgoing and incoming coordinator account identifiers (role-based, not personal contact details)
- Checklist item acknowledgements with timestamps
- Handover completion timestamp

**Completion point:** The workflow is complete when **all checklist items are acknowledged by both coordinators** and the allowlist has been updated. Partial acknowledgement leaves the handover open.

**Audit trail:** Each checklist item records who acknowledged it and when. The audit trail is retained in the pilot workspace and is visible to the innov8 team; it must not contain secrets or personal contact details.

**Safeguards:** Wallet safety, data minimization, privacy, and dispute escalation follow the shared safeguards above. Handover never transfers wallet recovery material — only role access.

**Pilot-ready checklist**

- [ ] Outgoing and incoming coordinators identified by account identifier
- [ ] All checklist items acknowledged by both parties
- [ ] `PILOT_COORDINATOR_ALLOWLIST` updated (incoming added, outgoing removed)
- [ ] Audit trail shows acknowledger and timestamp for every item
- [ ] No secrets or personal contact details in the handover record

---

### 3. Dispute escalation contact workflow

**Purpose:** Ensure every cooperative has a named, non-secret escalation path for disputes before trading begins.

**Responsibilities**

- **Coordinator:** Records the cooperative's escalation contacts as **role references** (for example, `pilot-support`, `cooperative-lead`) and confirms the escalation path (coordinator → innov8 support → mediator → security lead).
- **innov8 team / mediator:** Acknowledges the recorded escalation path and confirms it aligns with the [Mediator Decision-Making Guide](#️-mediator-decision-making-guide) escalation rules.

**Minimal data collected**

- Role references for escalation contacts (resolved through the private team directory)
- Reference to `PILOT_ESCALATION_CHANNEL` (channel name only)
- Acknowledgement timestamp and acknowledging account identifier

Do **not** record personal phone numbers, email addresses, recovery phrases, or private keys. Contact details live in the private team directory, not in this repository or workflow record.

**Completion point:** The workflow is complete when **escalation contacts are recorded by the coordinator and acknowledged by the innov8 team/mediator**. Until acknowledged, the cooperative's escalation path is considered unconfirmed.

**Escalation path:** Coordinator → innov8 pilot support (`PILOT_SUPPORT_CONTACT_ROLE`) → assigned mediator (from `PILOT_MEDIATOR_ALLOWLIST`) → security lead / platform on-call per the [Architecture ownership map](#architecture-ownership-map). Disputes themselves always follow the Mediator guide; this workflow only records who to contact.

**Safeguards:** Wallet safety, data minimization, privacy, and dispute escalation follow the shared safeguards above. Escalation messages share only trade identifier, dispute state, and evidence references.

**Pilot-ready checklist**

- [ ] Coordinator records role-based escalation contacts (no personal contact details)
- [ ] `PILOT_ESCALATION_CHANNEL` and `PILOT_SUPPORT_CONTACT_ROLE` configured
- [ ] innov8 team/mediator acknowledges the escalation path
- [ ] Escalation path matches the Mediator guide tiers
- [ ] Record contains no secrets or unnecessary personal data

---

### 4. Cooperative payout confirmation survey

**Purpose:** Confirm that a cooperative received and reconciled a settlement payout, closing the loop on the escrow lifecycle.

**Responsibilities**

- **Coordinator:** Confirms the payout was received by the cooperative's allowlisted public wallet, reconciles the amount against the settlement breakdown (delivered value, loss, fee, farmer payout, buyer refund), and records the confirmation.
- **Participant (farmer/buyer):** Confirms their portion of the payout matches expectations and acknowledges the confirmation.

**Minimal data collected**

- Trade identifier
- Cooperative public wallet address (already allowlisted)
- Confirmation outcome (received / discrepancy noted)
- Optional free-text note (must not contain secrets or personal data)
- Acknowledgement timestamp and acknowledging account identifier

No recovery phrases, private keys, or bank account details are collected.

**Completion point:** The workflow is complete when the **payout confirmation is recorded by the coordinator and acknowledged by the participant**. If a discrepancy is noted, the workflow does not close — escalate per the Mediator guide.

**Safeguards:** Wallet safety, data minimization, privacy, and dispute escalation follow the shared safeguards above. A discrepancy is treated as a potential dispute and escalated; the survey never alters settlement amounts or retries transactions.

**Pilot-ready checklist**

- [ ] Trade identifier and allowlisted public wallet address recorded
- [ ] Confirmation outcome recorded by coordinator
- [ ] Participant acknowledgement recorded
- [ ] Discrepancy path routes to the Mediator guide escalation, not a retry
- [ ] Record contains no secrets or unnecessary personal data

---

### Pilot workflow regression coverage

Changes to these workflows must keep existing behavior intact. Regression checks to run before a pilot release:

- With `PILOT_WORKFLOWS_ENABLED=false`, workflow screens are hidden and endpoints return `404`.
- Non-allowlisted users cannot create, edit, or acknowledge workflow records.
- Workflow records reject any field that looks like a recovery phrase, private key, or personal contact detail.
- Dispute escalation from any workflow routes to the Mediator guide path and does not bypass it.
- Settlement math and failure states (see [Failure states summary](#5-failure-states-summary)) are unchanged by workflow records.

## Participant & operator guides

- [Mediation response windows and escalation](docs/guides/mediation-response-windows.md)
- [Evidence hash verification](docs/guides/evidence-hash-verification.md)
- [Farmer delivery confirmation walkthrough](docs/guides/farmer-delivery-confirmation.md)
- [Settlement receipt interpretation](docs/guides/settlement-receipt-interpretation.md)

### Marketplace and dispute guides

- [Produce Catalog Data Dictionary](./docs/produce-catalog-data-dictionary.md) — fields, sensitivity, and on-chain counterparts for templates, trades, and delivery manifests.
- [Settlement Calculation Worked Examples](./docs/settlement-calculation-worked-examples.md) — fee and loss-sharing math with hand-checked payouts.
- [Buyer and Farmer Cancellation Policy](./docs/buyer-farmer-cancellation-policy.md) — who may cancel or refund at each trade status, and how.
- [Mediator Conflict Declaration Procedure](./docs/mediator-conflict-declaration.md) — when and how mediators recuse from a dispute.

## Handsoff notes

<!-- handsoff-issue-672 -->
- #672: [Mobile] Biometric unlock preference management

## Handsoff notes

<!-- handsoff-issue-673 -->
- #673: [Mobile] Sync conflict resolution for milestone edits

<!-- handsoff-issue-674 -->
- #674: [Mobile] Crop photo compression preview
