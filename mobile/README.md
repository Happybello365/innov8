# 🌾 Amana Mobile

This folder contains the official React Native mobile client for **Amana**, a decentralized escrow protocol designed to secure agricultural trade across different regions.

Amana eliminates the "Trust Gap" between buyers and sellers using Soroban Smart Contracts on the Stellar network, ensuring fair trade even when parties are hundreds of miles apart.

## About Amana

**Amana** provides a programmable safety net for regional commodity trading:

- **Smart Escrow**: Secure funds holding using cNGN/stablecoins on the Stellar network
- **Dynamic Loss Sharing**: Negotiable risk-sharing ratios (e.g., 50/50, 70/30) for handling transit accidents
- **Proof-of-Delivery (PoD)**: Mandatory video-based verification involving buyer and driver
- **Automated Settlement**: Flat 1% platform fee deducted upon successful trade completion
- **Volatility Protection**: Stellar Path Payments allow users to pay in local currency (NGN) while locking value in cNGN

## Mobile Features

- Wallet-based authentication via Stellar Freighter
- Secure token storage on device
- Offline-aware state management
- Mediator dispute resolution

## Offline handling

## Accessibility

Field evidence capture controls expose screen-reader labels and state. The
evidence capture screen labels the back navigation, evidence-type selector
(with selected/disabled state), capture area, retake, upload, cancel, and
success controls, and announces upload failures via an alert role. Network
rules for capture remain unchanged: submissions stay offline-disabled as
documented below.

Admin operations (stream clawback, lock, terminate) are guarded against
accidental submission when the mobile device is offline.

- **Detection** — built on `@react-native-community/netinfo`. The custom
  hook at `src/hooks/useNetworkStatus.ts` exposes a simple
  `{ isOffline: boolean }` derived from `isInternetReachable` and
  `isConnected`, so the admin screen reacts the moment connectivity is
  lost or restored.
- **Admin UX** — `src/screens/AdminStreamsOverviewScreen.tsx` renders an
  `OfflineBanner` (see `src/components/OfflineBanner.tsx`) at the top of
  the list and disables the **Clawback**, **Lock**, and **Terminate**
  buttons. Disabled buttons carry `accessibilityState={{ disabled: true }}`
  for screen-reader users and drop taps natively, so no submission is
  attempted while offline.
- **Why a hook wrapper** — the hook hides the full `useNetInfo` state,
  which keeps unit tests trivial: mock
  `src/hooks/useNetworkStatus.ts` with one function returning the
  desired `isOffline` value.
- **Caching** — for read-only screens the existing `offlineService`
  (`src/services/offline.service.ts`) already serves cached trades
  from SQLite while offline. Write paths (such as admin actions) are
  intentionally *not* queued and must wait until the device is back
  online.

### Tests

```bash
cd mobile
pnpm test
```

`AdminStreamsOverviewScreen.test.tsx` includes offline scenarios that
assert the banner is shown and that admin submit buttons are disabled
when `useNetworkStatus()` reports `isOffline: true`.

## Tech Stack

- **Framework**: React Native with Expo
- **Language**: TypeScript
- **Navigation**: React Navigation (stack-based)
- **State Management**: Zustand for lightweight store management
- **Wallet**: Stellar Freighter integration
- **Notifications**: Expo Push Notifications / Firebase Cloud Messaging
- **Secure Storage**: Expo Secure Store for token persistence
- **Code Quality**: ESLint, Prettier, TypeScript strict mode

## Getting Started

### Prerequisites

- Node.js 20+ / npm or yarn
- Expo CLI: `npm install -g expo-cli`
- iOS Simulator (on macOS) or Android Emulator

### Install dependencies

```bash
cd mobile
npm install
```

### Environment

Copy the example env file:

```bash
cp .env.example .env.local
```

Configure for your environment:

- `EXPO_PUBLIC_API_URL` – backend API endpoint (default: http://localhost:4000)
- `EXPO_PUBLIC_API_VERSION_PREFIX` – API version prefix (default: `/api/v1`). Leave as-is
  to use the versioned backend lane; set empty to fall back to legacy aliases (deprecated).
  Admin and health endpoints are never versioned.
- `EXPO_PUBLIC_STELLAR_NETWORK` – testnet or public network
- `EXPO_PUBLIC_PUSH_PROVIDER` – expo or firebase

### Run in development

```bash
npm start
```

Then select:

- `i` for iOS Simulator
- `a` for Android Emulator
- `w` for web (requires `expo-web`)

### Build for production

```bash
npm run build
```

### Type check

```bash
npm run type-check
```

### Lint

```bash
npm run lint
```

## Project structure

- `src/api/` – API client and service methods, plus admin error mapping ([docs/admin-errors.md](docs/admin-errors.md))
- `src/components/` – Shared UI components (e.g. `AdminErrorBanner`)
- `src/stores/` – Zustand state management
- `src/screens/` – Screen components
- `src/App.tsx` – Root app component
- `app.config.ts` – Expo configuration

## Admin error handling

Backend admin endpoints can return rich error payloads. The mobile app wraps
every Axios error in a typed `AdminApiError`, maps the backend `code` to a
user-friendly view (title / action), and renders it through a single
`AdminErrorBanner` component. 403s and network failures are handled with
the same component (sign-out / retry respectively). All four mobile admin
screens (`AdminStreamsOverview`, `AdminTradesBatch`, `AdminContract`,
`AdminFeatures`) use the same error pattern.

See [`docs/admin-errors.md`](docs/admin-errors.md) for the full code → action
table, the per-screen error-slot model, and how to add a new error code.

## High-value trade re-authentication (#269)

Confirming delivery or releasing funds on a trade **above a threshold** requires
a fresh biometric check (Face ID / fingerprint), falling back to the device
passcode, via `expo-local-authentication`. Trades at or below the threshold are
unaffected. If the check fails, is cancelled, or the device has no passcode or
biometrics, the action is blocked.

The threshold comes from the existing feature-flag mechanism:

| Flag | `enabled` | `value` |
|------|-----------|---------|
| `high_value_trade_reauth` | turns the check on/off (supports `rolloutPercentage`) | threshold in USDC |

Set it from the admin API, e.g. `PATCH /api/admin/features/high_value_trade_reauth`
with `{ "enabled": true, "value": 5000 }`. The app reads it from
`GET /features/high_value_trade_reauth`. If the flag cannot be loaded (offline,
API error) the check stays on with a default threshold of 1,000 USDC, so it is
never silently skipped. Logic: `src/services/highValueReauth.ts`.

## Tablet and large-screen layout (#270)

Breakpoints live in `src/constants/theme.ts` (`BREAKPOINTS`, `LAYOUT`) and are
read through `useResponsiveLayout()`:

- **≥ 768dp:** the trade list and trade detail render side by side (list pane
  38% of the width, clamped to 320–440dp). Tapping a trade updates the detail
  pane instead of pushing a new screen.
- **Tablet widths:** single-column screens (create trade, wallet connect,
  evidence capture, about, home, vault, trade detail) cap their content at
  720dp and centre it instead of stretching edge to edge.
- **Phones:** unchanged.

## Pilot cooperative activation

The end-to-end pilot runbook lives in the repository root at
[`docs/pilot-cooperative-activation.md`](../docs/pilot-cooperative-activation.md).
This section covers only what the mobile client does during activation.

**Coordinator (field coordinator) responsibilities**

- Confirm the cooperative is eligible and has been onboarded by the pilot
  coordinator before starting; the mobile app does not grant eligibility.
- Connect the participant's wallet (Stellar Freighter) on the device and verify
  the displayed public key with the participant. Never ask for, type, or store a
  secret key or recovery phrase in the app, in chat, or on paper.
- Collect only the minimum participant details required by the activation form
  (display name, cooperative, contact channel). Do not record ID numbers,
  addresses, or other personal data that the runbook does not require.
- Walk the participant through the activation steps and confirm each one on the
  device.

**Participant responsibilities**

- Keep their own wallet credentials; the coordinator never needs them.
- Review the activation summary shown on screen and confirm it is correct.
- Know the escalation path: if a dispute or a stuck activation arises, stop and
  contact the pilot coordinator or the assigned mediator rather than retrying
  payments or sharing credentials.

**Offline behavior during activation**

Activation steps that depend on the network (wallet balance/account lookup,
submitting the activation request, and any on-chain confirmation) follow the
same guard pattern as the admin actions described under
[Offline handling](#offline-handling): when `useNetworkStatus()` reports
`isOffline: true`, those controls are disabled with
`accessibilityState={{ disabled: true }}` and an inline explanation is shown
next to them. Nothing is queued or retried automatically — the coordinator
waits until connectivity returns and then re-runs the step. Read-only screens
continue to serve cached data through `offlineService`.

**Completion point**

Activation is complete when the participant's wallet is connected, the
activation request has been submitted successfully while online, and the
confirmation is visible on the device. At that point the coordinator records
completion in the pilot tracker and hands the participant over to normal trade
flows. Anything short of that (offline, failed submission, unverified wallet) is
not complete.

**Scope note:** this section is documentation only. No mobile behavior,
screens, or configuration changed as part of the activation runbook.

## Pilot field coordinator guidance

Field coordinators running the pilot should walk each farmer and buyer through the
[farmer and buyer role training session](../docs/pilot/farmer-buyer-training-session.md)
before their first trade, then use the
[first funded trade facilitator checklist](../docs/pilot/first-funded-trade-checklist.md)
to confirm the workflow is complete. The checklist is complete only when the buyer's
funds are held in escrow, proof-of-delivery has been verified by both buyer and driver,
and settlement has released funds to the seller (minus the 1% platform fee).

Mobile-specific safeguards coordinators should confirm on each participant device:

- **High-value trade re-authentication** — confirming delivery or releasing funds on a
  trade above the configured threshold requires a fresh biometric or device-passcode
  check (see [High-value trade re-authentication](#high-value-trade-re-authentication-269)).
  If the check fails or the device has no lock screen, the action is blocked; the
  participant must enable a device passcode or biometrics before the trade can proceed.
- **Offline behavior** — read-only screens serve cached trades from SQLite while
  offline, but write paths (including admin actions) are never queued and must wait
  until the device is back online. Coordinators should not ask participants to retry
  payments or evidence uploads while offline.
- **No secrets or unnecessary personal data** — never ask participants to share seed
  phrases, private keys, passwords, or one-time codes, and do not collect ID documents
  or personal details beyond what the trade flow itself requests. Tokens are stored in
  Expo Secure Store and are never logged.

**Dispute escalation path for field coordinators:**

1. Ask the buyer and seller to record the issue in the trade's dispute thread with the
   evidence already captured (photos/video, delivery notes) — no extra personal data.
2. If the parties cannot agree, the assigned mediator reviews the evidence and proposes
   a resolution through the app's mediator dispute resolution flow.
3. If the mediator is unavailable or the dispute remains unresolved, escalate to the
   pilot operations lead with the trade ID only; do not forward screenshots containing
   wallet addresses, tokens, or personal information.

## Backend integration

This mobile client integrates with the Amana backend API described in the monorepo documentation.

## Notes

- The mobile app uses the same backend authentication and trade services as the web application.
- Payloads are optimized for low-bandwidth mobile environments.
- Secure token storage prevents credentials from being logged or exposed.
