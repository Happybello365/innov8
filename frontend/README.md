# 🌾 innov8 Frontend

The official Next.js web application for **innov8**, a decentralized escrow protocol designed to secure agricultural trade across different regions.

innov8 eliminates the "Trust Gap" between buyers and sellers using Soroban Smart Contracts on the Stellar network, ensuring fair trade even when parties are hundreds of miles apart.

## About innov8

**innov8** provides a programmable safety net for regional commodity trading:

- **Smart Escrow**: Secure funds holding using cNGN/stablecoins on the Stellar network
- **Dynamic Loss Sharing**: Negotiable risk-sharing ratios (e.g., 50/50, 70/30) for handling transit accidents
- **Proof-of-Delivery (PoD)**: Mandatory video-based verification involving buyer and driver
- **Automated Settlement**: Flat 1% platform fee deducted upon successful trade completion
- **Volatility Protection**: Stellar Path Payments allow users to pay in local currency (NGN) while locking value in cNGN

## Frontend Responsibilities

This folder is the user-facing interface for buyers, sellers, and mediators interacting with the innov8 escrow protocol.

## Features

- Next.js 16 App Router
- React 19 UI components
- Tailwind CSS styling
- Playwright visual regression testing
- Jest unit/integration testing
- Stellar wallet integration via Freighter
- Privacy-first analytics instrumentation

## Getting Started

### Prerequisites

- Node.js 20+ / npm
- A `.env.local` file configured for the frontend environment

### Install dependencies

```bash
cd frontend
npm install
```

### Environment

Copy the example env file and configure your runtime variables:

```bash
cp .env.example .env.local
```

### Run in development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build

```bash
npm run build
```

### Start production server

```bash
npm run start
```

### Linting

```bash
npm run lint
```

### Tests

```bash
npm test
npm run test:coverage
npm run test:visual
```

### Visual regression tests

```bash
npm run test:visual
npm run test:visual:update
```

## Pilot Workflows

The pilot area exposes four user-facing workflows for coordinators and participants. All of them are read/write screens under the pilot routes and reuse the existing wallet and auth helpers rather than introducing new ones.

### Wallet and authorization requirements

- Every pilot screen requires a connected Stellar wallet. Connection state comes from `useAuth` and route access is gated by `useWalletGuard`; unauthenticated or disconnected users are redirected to the wallet connect flow before any pilot form renders.
- Forms never ask for seed phrases, secret keys, private keys, or wallet passwords. Signing, when required, happens through the connected wallet provider (Freighter) and the UI only displays the resulting public key and transaction hash.
- Coordinator-only actions (publishing a checklist, recording an escalation contact, closing a consent round) are hidden and rejected for participant wallets. Authorization is enforced by the backend; the UI only reflects the returned role.

### Consent collection

- **Where**: pilot consent screen, reachable by coordinators from the pilot dashboard and by participants from their invitation link.
- **Coordinator responsibilities**: select the pilot cohort, publish the consent text version, and monitor acknowledgement counts. The coordinator cannot edit a participant's response.
- **Participant responsibilities**: review the consent text and record an explicit accept or decline.
- **Data requested**: wallet public key (from the session, not typed), display name, role (coordinator/participant), consent version, decision, and timestamp.
- **Data explicitly not requested**: email address, phone number, government ID, date of birth, bank details, seed phrase or secret key, and any free-text personal narrative.
- **Completion state**: the workflow is complete for a participant once a decision is recorded for the current consent version; the screen shows an "Acknowledged" badge with the version and timestamp. Coordinators see the workflow as complete when every invited participant has a recorded decision. A new consent version resets participants to "Pending".

### Coordinator handover checklist

- **Where**: pilot handover screen, visible to coordinators and read-only for participants.
- **Coordinator responsibilities**: tick each handover item (wallet funded, mediator contact confirmed, escalation path shared, payout schedule agreed) and submit the checklist. Only the coordinator can mark items complete.
- **Participant responsibilities**: review the shared checklist and acknowledge receipt.
- **Data requested**: checklist item states, optional short note per item (capped length), wallet public key, and timestamps.
- **Data explicitly not requested**: participant contact details, off-platform credentials, or any secret material.
- **Completion state**: items render as "Open" or "Done"; the checklist shows "Handover complete" once all items are ticked and the participant has acknowledged. Acknowledgement is displayed as a timestamped badge and cannot be silently cleared.

### Dispute escalation contacts

- **Where**: pilot escalation screen, reachable from the pilot dashboard and from any active escrow detail view.
- **Coordinator responsibilities**: record the mediator and escalation contact for the pilot, confirm the escalation window, and keep the contact current.
- **Participant responsibilities**: confirm they can see the escalation contact and raise a dispute through the provided path rather than off-platform.
- **Data requested**: mediator display name, role, wallet public key or on-platform handle, escalation window, and an optional note.
- **Data explicitly not requested**: personal phone numbers, home addresses, email addresses, or any private keys. Contacts are referenced by on-platform handle or public key only.
- **Completion state**: the screen shows "Escalation contact confirmed" once a contact is recorded and acknowledged by the participant. If no contact is recorded, the screen shows a blocking "Escalation contact required" notice and links to the mediator directory.

### Cooperative payout confirmation survey

- **Where**: pilot payout survey screen, shown to participants after a payout is marked settled and to coordinators as a summary view.
- **Coordinator responsibilities**: confirm the payout batch is settled before the survey opens, and review aggregate responses only.
- **Participant responsibilities**: confirm whether the payout amount and timing matched expectations and optionally add a short comment.
- **Data requested**: payout reference, confirmation choice (received / not received / partial), optional short comment, wallet public key, and timestamp.
- **Data explicitly not requested**: bank account numbers, payout destination details, identity documents, or contact information. Payout references are opaque identifiers, not account data.
- **Completion state**: the survey shows "Submitted" with a timestamp once a response is recorded, and the participant cannot submit twice for the same payout reference. Coordinators see per-payout counts of submitted responses, never individual comments attributed to a wallet.

### Pilot checklist for reviewers

- [ ] Connect a wallet and confirm `useWalletGuard` redirects when disconnected.
- [ ] Complete consent collection as a participant and verify the "Acknowledged" state.
- [ ] Tick and submit the handover checklist as a coordinator; verify participants see it read-only.
- [ ] Record an escalation contact and verify the "Escalation contact confirmed" state.
- [ ] Submit the payout confirmation survey and verify duplicate submission is blocked.
- [ ] Confirm no pilot form requests a seed phrase, secret key, email, phone number, or bank details.

## Pilot cooperative activation

Pilot cooperatives use the frontend to activate their account before trading. The user-facing flow is:

1. **Connect wallet** — the participant connects a Stellar wallet (e.g. Freighter) from the activation page. The frontend never asks for, stores, or transmits a secret key or seed phrase; signing happens inside the wallet extension.
2. **Confirm public address** — the participant reviews and confirms the public wallet address shown by the wallet. Only the public address is shared with the backend.
3. **Complete minimal profile** — the participant supplies only the fields required for cooperative eligibility (cooperative name and contact details). No unnecessary personal data is requested, and nothing beyond what the README's data-minimization guidance allows is collected.
4. **Activated dashboard state** — once the profile is saved and the backend confirms activation, the participant lands on the activated dashboard.

**Completion point:** the workflow is complete when the participant reaches the activated dashboard state and the coordinator confirms the cooperative is listed as active. Until then, the account remains pending and cannot create or fund escrows.

Coordinator and participant responsibilities, wallet safety, privacy, and dispute-escalation expectations are defined in the root [Cooperative account activation runbook](../docs/runbooks/cooperative-account-activation.md) and the [pilot checklist](../docs/runbooks/cooperative-account-activation.md#pilot-checklist). This section documents the existing frontend behavior only; no frontend code or configuration changed as part of this runbook.

## Notes

- `app/` contains the Next.js application and page routing.
- `src/` contains shared components, hooks, and utilities.
- `public/` holds static assets and images.
- `playwright.config.ts` controls Playwright visual regression.

## Repository Scope

This frontend lives inside the `frontend/` folder of the innov8 monorepo. It serves as the UI for buyers, sellers, and mediators interacting with the backend API.

If you are consuming the backend API, point the frontend environment configuration to the correct backend endpoint.

## Pilot participant guidance

Before using the pilot build, farmers and buyers should complete the role training session and review the regional produce onboarding template:

- **Role training session**: [docs/pilot/role-training-session.md](../docs/pilot/role-training-session.md) — coordinator and participant responsibilities, and the point at which the workflow is complete.
- **Regional produce onboarding template**: [docs/pilot/regional-produce-onboarding-template.md](../docs/pilot/regional-produce-onboarding-template.md) — the fields and steps a coordinator walks through with each participant.

Wallet-safety and privacy expectations in the UI:

- **Never enter a seed phrase or private key** into any innov8 screen. Wallet signing happens in Freighter; the app only requests a signature for the specific transaction being confirmed.
- **Only required trade fields are collected** (produce, quantity, price, delivery window, loss-sharing ratio). Do not add personal data to free-text fields; anything typed there is visible to the counterparty and mediator.
- **Verify the counterparty and amount** in the Freighter prompt before approving, and confirm the escrow address shown in the UI matches the one in your wallet.

Dispute escalation path:

1. Raise the issue in the trade thread so both parties and the assigned mediator can see it.
2. If unresolved, the mediator reviews the Proof-of-Delivery evidence and proposes a loss-sharing outcome.
3. If the mediator cannot resolve it, escalate to the pilot coordinator using the contact listed in the role training session. Do not share seed phrases or full identity documents during escalation.
=======
