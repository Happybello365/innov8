# First Funded Trade Facilitator Checklist

This checklist walks a pilot coordinator and the two participants (buyer and seller) through the **first funded trade** on innov8. It maps every step to existing backend behavior so that the pilot exercises the same code paths as production, and it records the safeguards required by the README (wallet safety, data minimization, and dispute escalation).

Use it as a runbook for the first trade and as a verification record afterwards.

---

## 1. Roles and responsibilities

### Coordinator (pilot facilitator)

| Responsibility | What it means in practice |
| --- | --- |
| **Eligibility confirmation** | Confirm both participants meet the README cooperative eligibility rules before any funds move. Record the confirmation in the pilot log. |
| **Wallet provisioning** | Ensure each participant has a wallet address configured and can see their balance. The coordinator never holds, receives, or types a participant's private key or seed phrase. |
| **Cap configuration** | Confirm the pilot trade cap is active and correctly sized before the trade is created (see [Step 2](#step-2--confirm-the-pilot-trade-cap)). |
| **Monitoring** | Watch the trade through funding, delivery, confirmation, release, and settlement. Be reachable for escalation during the whole window. |
| **Escalation routing** | If a dispute is opened, route it to a mediator per the README dispute-escalation guidance. The coordinator does not adjudicate. |

### Buyer (participant)

- Funds escrow for the agreed amount, within the pilot cap.
- Confirms proof of delivery (PoD) after receiving the goods/services.
- Raises a dispute through the platform if delivery does not match the agreement — never by sending funds outside the escrow flow.

### Seller (participant)

- Delivers the goods/services as agreed and provides proof of delivery.
- Confirms PoD / completion so the release can proceed.
- Raises a dispute through the platform if the buyer does not confirm or the terms are disputed.

### Mediator (escalation only)

- Engaged only when a dispute is initiated via `DisputeService`.
- Reviews the on-platform evidence; does not request secrets or unnecessary personal data.

---

## 2. Pre-flight (coordinator, before the trade)

### Step 1 — Confirm eligibility

- [ ] Both participants have completed the README cooperative eligibility checks.
- [ ] Both participants have acknowledged the wallet-safety rules: **never share a private key or seed phrase**, and the platform/coordinator will never ask for one.
- [ ] Both participants know how to open a dispute and that disputes escalate to a mediator.

### Step 2 — Confirm the pilot trade cap

The pilot is bounded by `PILOT_MAX_TRADE_AMOUNT_USDC` and enforced by `PilotTradeCapService`, with the `pilot_trade_cap` kill switch as the operational off-ramp.

- [ ] `PILOT_MAX_TRADE_AMOUNT_USDC` is set to the intended pilot ceiling in the environment configuration.
- [ ] The `pilot_trade_cap` kill switch is **enabled** (cap enforced) for the pilot window.
- [ ] The agreed trade amount is **at or below** `PILOT_MAX_TRADE_AMOUNT_USDC`. If it is above, stop — do not proceed; the trade must be re-scoped.
- [ ] The coordinator knows how to flip the `pilot_trade_cap` kill switch if the pilot must be halted.

> Operational note: the kill switch is the documented way to stop new capped trades during the pilot. Flipping it does not unwind an in-flight trade; use the dispute path for that.

### Step 3 — Wallet provisioning and balance check

- [ ] Each participant has a wallet address on file (address only — never a key).
- [ ] `WalletService` balance checks succeed for both wallets.
- [ ] The buyer's wallet shows sufficient balance to cover the trade amount **plus** any network fees.
- [ ] The seller's wallet is reachable and can receive the released funds.

---

## 3. Trade execution

### Step 4 — Create the trade

- [ ] The trade is created through `TradeService` with the agreed amount, buyer, seller, and terms.
- [ ] `PilotTradeCapService` accepts the trade (amount within `PILOT_MAX_TRADE_AMOUNT_USDC`, kill switch in the enforcing state).
- [ ] The trade record shows the expected state and the agreed amount. Record the trade ID in the pilot log.

### Step 5 — Buyer funds escrow

- [ ] The deposit transaction is built by the existing deposit tx builder (the same path used outside the pilot).
- [ ] The buyer signs and submits the deposit transaction **from their own wallet**. The coordinator does not sign on the buyer's behalf and never sees the key.
- [ ] The deposit confirms on-chain and the trade moves to the funded state.
- [ ] `WalletService` reflects the escrowed amount; the buyer's available balance is reduced accordingly.
- [ ] Record the deposit transaction hash in the pilot log.

### Step 6 — Seller delivers

- [ ] The seller delivers the goods/services per the agreed terms.
- [ ] The seller provides proof of delivery (PoD) through the platform. PoD should contain only what is needed to verify delivery — no unnecessary personal data, no secrets.

### Step 7 — Both parties confirm PoD

- [ ] The buyer confirms receipt / PoD.
- [ ] The seller confirms completion / PoD.
- [ ] Both confirmations are recorded on the trade. If either party does not confirm within the agreed window, go to [Step 9](#step-9--dispute-initiation-if-needed).

### Step 8 — Release and settlement

- [ ] Release is triggered through the existing release path once both PoD confirmations are present.
- [ ] Funds move from escrow to the seller's wallet.
- [ ] Settlement is recorded on the trade.
- [ ] `WalletService` reflects the seller's increased balance and the buyer's final balance.
- [ ] Record the release/settlement reference in the pilot log.

**Completion point:** the workflow is complete when **funds are released to the seller and settlement is recorded** on the trade. Anything short of that — including a confirmed deposit with no release — is not a completed trade.

### Step 9 — Dispute initiation (if needed)

If delivery fails, PoD is disputed, or a party stops responding:

- [ ] A dispute is opened through `DisputeService` by the affected participant.
- [ ] The dispute references the trade ID and the relevant evidence (deposit tx, PoD, messages on-platform).
- [ ] The coordinator routes the dispute to a mediator per the README escalation guidance and does **not** attempt to resolve it directly.
- [ ] No funds are released while the dispute is open.
- [ ] Evidence shared with the mediator is limited to what is necessary — no secrets, no unnecessary personal data.

---

## 4. Safeguards (apply to every step)

- **Wallet safety:** private keys and seed phrases are never shared, typed into the platform, or requested by the coordinator or mediator. Participants sign only from their own wallets.
- **Data minimization:** collect and share only what the trade requires. Do not request government IDs, passwords, seed phrases, or other unnecessary personal data. PoD and dispute evidence should be the minimum needed to verify the claim.
- **Dispute escalation:** disputes go through `DisputeService` and escalate to a mediator. The coordinator facilitates but does not adjudicate.
- **Cap enforcement:** every pilot trade stays within `PILOT_MAX_TRADE_AMOUNT_USDC` while the `pilot_trade_cap` kill switch is enforcing.

---

## 5. Pilot-ready verification checklist

Run this after the first trade to confirm the pilot is ready to repeat.

- [ ] Eligibility was confirmed for both participants before funds moved.
- [ ] `PILOT_MAX_TRADE_AMOUNT_USDC` was set and the `pilot_trade_cap` kill switch was in the enforcing state.
- [ ] The trade amount was at or below the pilot cap.
- [ ] The trade was created via `TradeService` and the cap check passed via `PilotTradeCapService`.
- [ ] The deposit transaction was built by the existing deposit tx builder and signed by the buyer's own wallet.
- [ ] `WalletService` balance checks passed before funding and reflected balances after funding and after release.
- [ ] Delivery and PoD were confirmed by both buyer and seller.
- [ ] Release completed and settlement was recorded (the completion point).
- [ ] No secrets were requested or shared at any point.
- [ ] No unnecessary personal data was collected for PoD or dispute evidence.
- [ ] The dispute path via `DisputeService` was explained to both participants and the mediator escalation route was known.
- [ ] The pilot log contains: trade ID, deposit tx hash, PoD confirmations, release/settlement reference, and any dispute reference.

---

## 6. Representative scenario walkthrough

A minimal end-to-end example to rehearse before the live trade. Amounts are illustrative; use the configured `PILOT_MAX_TRADE_AMOUNT_USDC` as the ceiling.

1. **Pre-flight.** Coordinator confirms buyer and seller are eligible, explains wallet safety and the dispute path, and confirms `PILOT_MAX_TRADE_AMOUNT_USDC` is set with the `pilot_trade_cap` kill switch enforcing. The agreed amount is within the cap.
2. **Wallets.** `WalletService` balance checks pass for both wallets. The buyer has enough for the amount plus fees. No keys are exchanged.
3. **Create trade.** Coordinator (or buyer) creates the trade via `TradeService`. `PilotTradeCapService` accepts it. Trade ID is logged.
4. **Fund escrow.** The deposit tx is built by the deposit tx builder; the buyer signs from their own wallet and submits. The deposit confirms; the trade is funded; `WalletService` shows the escrowed amount. Deposit tx hash is logged.
5. **Deliver.** Seller delivers and submits PoD through the platform (minimal evidence only).
6. **Confirm PoD.** Buyer confirms receipt; seller confirms completion. Both confirmations are recorded.
7. **Release and settle.** Release is triggered; funds move to the seller; settlement is recorded; `WalletService` shows final balances. **This is the completion point.** Release reference is logged.
8. **Close-out.** Coordinator completes the verification checklist in Section 5 and files the pilot log.

**Alternate path (dispute).** If the buyer does not receive the goods, or PoD is contested, the buyer opens a dispute via `DisputeService` referencing the trade ID and on-platform evidence. The coordinator routes it to a mediator and pauses release. No secrets or unnecessary personal data are shared with the mediator. The trade is not marked complete until the dispute is resolved and, if applicable, release and settlement are recorded.

---

## 7. Operational configuration reference

| Setting / component | Purpose | Pilot value |
| --- | --- | --- |
| `PILOT_MAX_TRADE_AMOUNT_USDC` | Maximum trade amount allowed during the pilot | Set to the agreed pilot ceiling |
| `pilot_trade_cap` kill switch | Enables/disables cap enforcement; operational off-ramp | **Enforcing** during the pilot window |
| `PilotTradeCapService` | Enforces the cap on trade creation | Active |
| `TradeService` | Creates and tracks the trade | Active |
| Deposit tx builder | Builds the escrow deposit transaction | Active |
| `WalletService` | Balance checks and balance reflection | Active |
| `DisputeService` | Opens and tracks disputes for mediator escalation | Active |

If the pilot must be halted, flip the `pilot_trade_cap` kill switch to stop new capped trades, and use `DisputeService` for any in-flight trade that cannot complete normally.