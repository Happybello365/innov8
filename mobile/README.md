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

## Field Agent Device Setup Checklist (#742)

Pilot field agents use their own phones to capture proof-of-delivery evidence and
confirm trades. This checklist is the single source of truth for getting a device
pilot-ready. It is referenced from the main [README](../README.md).

### Roles and responsibilities

**Coordinator (pilot lead / ops)**

- Confirms the agent is onboarded on the backend and has the correct role before
  handing over a device or install link.
- Shares the install link / build channel and the `EXPO_PUBLIC_*` values the agent
  needs (API URL, network, push provider) — never credentials.
- Creates or approves the agent's Stellar wallet **on the agent's own device**; the
  coordinator never asks for, receives, or stores a seed phrase or private key.
- Verifies the agent can see their assigned trades and that the device appears in
  the push notification provider console.
- Records completion of this checklist for the pilot log and is the first point of
  contact for setup problems.

**Field agent (device owner)**

- Installs the app from the link provided and completes every item below on their
  own device.
- Keeps the device passcode and biometrics enabled; the app uses them for
  high-value trade re-authentication (see above).
- Connects their own wallet and never shares the seed phrase, private key, or
  device passcode with anyone, including the coordinator.
- Reports lost/stolen devices or suspected compromise to the coordinator
  immediately so the wallet can be rotated.

### Checklist

1. **Install and environment**
   - [ ] App installed from the coordinator-provided build/link.
   - [ ] `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_STELLAR_NETWORK`, and
         `EXPO_PUBLIC_PUSH_PROVIDER` match the pilot environment (see
         [Environment](#environment)).
2. **Device permissions**
   - [ ] Camera — required for proof-of-delivery video capture.
   - [ ] Microphone — required for proof-of-delivery audio.
   - [ ] Photos / media library — only if the agent attaches existing evidence.
   - [ ] Notifications — required for trade and dispute alerts.
   - [ ] Biometrics / device passcode — required for high-value trade
         re-authentication (`expo-local-authentication`).
   - [ ] Location is **not** requested; do not enable it for the pilot.
3. **Wallet connection**
   - [ ] Wallet created or imported on the device via the app's wallet flow
         (Stellar Freighter / in-app wallet).
   - [ ] Seed phrase written down offline by the agent and stored securely; it is
         never typed into chat, email, or a coordinator form.
   - [ ] Wallet address visible in the app and matches the address the coordinator
         registered for the agent.
   - [ ] A small test balance is visible on the pilot network.
4. **Offline readiness**
   - [ ] App opened once while online so cached trades are populated
         (`offlineService`, SQLite).
   - [ ] Airplane mode toggled on: cached trades still render and the
         `OfflineBanner` appears on admin screens.
   - [ ] Agent understands that write actions (trade confirmation, admin actions)
         are **not** queued offline and must wait for connectivity.
5. **Notifications**
   - [ ] Push permission granted and a test notification received from the
         coordinator.
   - [ ] Agent knows where trade and dispute alerts appear in the app.
6. **Privacy and data minimization**
   - [ ] No seed phrases, private keys, API keys, or passwords are collected,
         screenshotted, or shared during setup.
   - [ ] Only the minimum personal data needed for the pilot (name, contact,
         wallet address) is recorded by the coordinator.
   - [ ] Evidence captured in the field is limited to what the trade requires
         (proof-of-delivery video/photo); no unrelated personal data.

### Completion point

Setup is **complete** when all six sections above are ticked, the agent has
successfully opened one assigned trade, viewed its detail, and received one test
push notification. The coordinator records the completion date and device model in
the pilot log. Until then the agent should not be assigned live trades.

### Dispute escalation reminder

If a trade goes wrong, the agent must not attempt to settle off-platform. They
raise a dispute in the app, attach the proof-of-delivery evidence, and follow the
mediator escalation path described in the main README. The coordinator is notified
and acts as the pilot liaison with the mediator.

## Backend integration

This mobile client integrates with the Amana backend API described in the monorepo documentation.

## Notes

- The mobile app uses the same backend authentication and trade services as the web application.
- Payloads are optimized for low-bandwidth mobile environments.
- Secure token storage prevents credentials from being logged or exposed.
