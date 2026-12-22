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
