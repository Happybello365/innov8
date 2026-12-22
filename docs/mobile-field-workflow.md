# Mobile Field Workflow Setup

How to prepare a phone for a pilot delivery and what to do on site.

**Audience:** pilot coordinators, field participants (buyers, sellers), and mobile contributors.
**Related:** [mobile README](../mobile/README.md), [device matrix](../mobile/docs/DEVICE_MATRIX.md),
[pilot demo script](./pilot-demo-script.md).

> **Current limitation:** [`EvidenceCaptureScreen`](../mobile/src/screens/EvidenceCaptureScreen.tsx)
> simulates capture with a placeholder file; it does not open the camera. Use it for
> screen walkthroughs only. Its upload calls `POST /trades/:id/evidence`, which the
> backend does not currently expose (video uploads use `POST /evidence/video`), so expect
> the upload to fail. Agree on another evidence channel with the coordinator until this is fixed.

## Prerequisites

- iOS 16+ or Android 12 (API 31)+.
- Node.js 20+ and a backend the phone can reach.
- A **testnet** wallet, and a device passcode or biometrics. High-value actions are
  blocked on devices with neither.

## Set up (coordinator, before travel)

```bash
cd mobile
npm install
cp .env.example .env.local
npm start
```

| Variable | Field setting |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Reachable backend URL. On a physical phone `localhost` is the phone itself; use the computer's LAN address or a staging HTTPS URL |
| `EXPO_PUBLIC_API_VERSION_PREFIX` | `/api/v1` |
| `EXPO_PUBLIC_STELLAR_NETWORK` | `testnet` |
| `EXPO_PUBLIC_PUSH_PROVIDER` | `expo` or `firebase` |
| `EXPO_PUBLIC_CRASH_REPORTING_ENABLED` | `false` unless participants have been told |

Before leaving a good connection:

- [ ] Connect the wallet and confirm the address and network.
- [ ] Open the trade list so trades are cached on the device.
- [ ] Walk through the evidence screen and confirm the fallback evidence channel.
- [ ] Charge the phone and agree on an out-of-band contact.

## On site

1. Open the trade and match its ID, goods, and quantity to the delivery.
2. Get consent from everyone who may appear in evidence, including the driver.
3. Open evidence capture, choose video or photo, and capture (simulated today).
4. Record the real evidence through the agreed fallback channel. Once in-app upload
   works, upload while online and wait for **Evidence Uploaded**.
5. The buyer inspects the goods before confirming delivery. Confirm only what was
   received; complete the biometric or passcode check if asked.
6. Refresh the trade and check its status before anyone leaves.

## Working offline

| Action | Offline behaviour |
| --- | --- |
| View trades | Previously cached trades are available and may be stale |
| Create trade | Can be queued on the device and synced later; server rejections stay visible as failed |
| Upload evidence | Not queued. Stay on the screen and retry when connected |
| Admin actions | Disabled |

A queued trade is **not** an escrow. Do not hand over goods until the trade is
visible as funded online.

## Failures and escalation

| Problem | Action |
| --- | --- |
| API unreachable | Check signal, API URL, and that phone and computer share a network |
| Upload fails | Expected today (see the limitation above); use the fallback channel |
| Biometric check fails | Use the device passcode; never use someone else's device |
| Transaction result unclear | Refresh and check status before retrying |
| Goods missing or damaged | Do not confirm delivery; open a dispute |
| Phone lost | Tell the coordinator and secure the wallet from another device |

Escalate to the pilot coordinator with the trade ID, time, app version, and exact
error. If anyone is unsafe, leave first and report later. Report security problems
through [SECURITY.md](../SECURITY.md), not public issues.

## Privacy

- Record only the goods and handover. Avoid faces, ID documents, plates, and homes
  unless they are required and consented to.
- Never photograph or share a recovery phrase.
- Cached trades remain on the device, so do not share unlocked phones.
- See the [retention schedule](./trade-data-retention.md) for how long records are kept.

## Verify

```bash
cd mobile
npm run type-check
npm test -- EvidenceCapture OfflineBanner OfflineQueueList
```
