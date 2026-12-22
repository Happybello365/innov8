# Farmer and Buyer Role Training Session

**Audience:** Pilot farmers, pilot buyers, and session facilitators
**Scope:** innov8 Pilot area — trade lifecycle, wallet safety, privacy, and dispute escalation
**Status:** Pilot-ready

---

## 1. Purpose

This guide prepares pilot farmers and buyers to complete a trade end-to-end on innov8 without exposing wallet secrets or unnecessary personal data, and to escalate problems through the documented dispute path. It is a companion to the README (cooperative eligibility, wallet safety, mediator responsibilities, escalation expectations) and to `docs/evidence-data-lifecycle.md`. Where this guide and the README disagree, the README wins.

---

## 2. Roles and responsibilities

### 2.1 Coordinator (facilitator)

The coordinator runs the session, owns the pilot roster, and is the first point of contact for participants who are blocked.

- Confirms each participant is eligible under the README cooperative eligibility rules before onboarding them to a pilot trade.
- Walks participants through the wallet connect flow and verifies they can sign in without anyone asking for a seed phrase or private key.
- Sets up the representative pilot scenario (Section 4) and confirms both sides can see the same trade.
- Records attendance and completion using the checklist in Section 7.
- Routes disputes to a mediator per Section 6; never adjudicates a dispute personally.
- Collects only the minimum participant details needed for the pilot roster (name, role, contact channel, wallet address). No identity documents, no seed phrases, no private keys.

### 2.2 Farmer (participant)

- Creates or accepts a trade offer with only the required trade fields (Section 5).
- Funds or awaits funding according to the trade terms, then delivers goods and submits proof of delivery (PoD).
- Confirms receipt of payment and releases funds only after the buyer confirms delivery.
- Reports problems through the in-app dispute flow rather than off-platform channels.

### 2.3 Buyer (participant)

- Reviews the trade offer, funds the trade through the app's wallet connect flow, and confirms delivery after inspecting goods.
- Requests evidence through the trade's evidence request flow when something does not match the offer.
- Opens a dispute when the trade cannot be completed as agreed (Section 6).

### 2.4 Mediator (referenced, not trained here)

Mediator responsibilities and escalation expectations are defined in the README. This session only teaches participants **when** and **how** to reach a mediator. High-value trades require a mediator quorum as implemented in `mediatorQuorum.service.ts`; participants do not configure the quorum, they are simply told that a high-value dispute will involve more than one mediator and may take longer.

---

## 3. Trade lifecycle

The pilot scenario walks through the five stages below. Each stage maps to existing routes and helpers — do not reimplement or restate their rules in training materials; link to them.

| Stage | What the participant does | Where it lives |
| --- | --- | --- |
| **Create** | Farmer or buyer drafts a trade offer with the required fields. | Trade creation route; validation helpers in the trade domain. |
| **Fund** | Buyer connects a wallet through the app's wallet connect flow and funds the trade. | Wallet connect flow; funding route. |
| **Deliver with PoD** | Farmer delivers goods and submits proof of delivery (photo, timestamp, location as required by the trade). | PoD submission route; evidence handling per `docs/evidence-data-lifecycle.md`. |
| **Confirm** | Buyer inspects goods and confirms delivery in the app. | Confirmation route. |
| **Release** | Funds are released to the farmer once confirmation is recorded. | Release route; wallet safety rules in the README. |

**Facilitator note:** At each stage, pause and ask the participant to read the on-screen confirmation. The goal is that they can explain the stage back to you in their own words before moving on.

---

## 4. Representative pilot scenario

Use this scenario for the live walkthrough. It is deliberately small and uses no real personal data.

1. **Coordinator** creates a pilot trade between a test farmer and a test buyer for a small, low-value lot (for example, 10 kg of a staple crop) using placeholder names and a test wallet address.
2. **Farmer** reviews the offer, confirms the required fields are present, and accepts.
3. **Buyer** connects a test wallet through the app's wallet connect flow, verifies the displayed address matches the one they expect, and funds the trade.
4. **Farmer** marks the trade as delivered and submits a PoD using a placeholder image and the test location.
5. **Buyer** confirms delivery and the trade moves to release.
6. **Coordinator** opens a second, deliberately broken trade and walks the participant through opening a dispute and responding to an evidence request.

**Do not** use real wallet seed phrases, real private keys, real identity documents, or real customer data in the pilot scenario. Test wallets only.

---

## 5. Wallet safety

These rules are non-negotiable and are repeated from the README for emphasis:

- **Never share a seed phrase or private key.** No coordinator, mediator, support agent, or "verification" step will ever ask for one. If someone asks, stop and report it to the coordinator.
- **Verify the address before funding.** Compare the address shown in the app's wallet connect flow against the address the participant expects. If they differ, do not fund — open a dispute or contact the coordinator.
- **Use the app's wallet connect flow only.** Do not paste seed phrases into websites, chat messages, or third-party tools.
- **Test wallets for the pilot.** Participants use a dedicated pilot wallet with a small balance, not their main wallet.

---

## 6. Privacy and data minimization

- **Only required trade fields.** Participants enter only the fields the trade form marks as required. Do not add free-text notes containing personal data, phone numbers, or addresses that are not part of the trade.
- **Evidence handling.** PoD images and any evidence submitted during a dispute are handled per `docs/evidence-data-lifecycle.md`. Participants are told what is retained, for how long, and who can see it before they upload.
- **No secrets in evidence.** Participants must not photograph or upload documents containing seed phrases, private keys, bank details, or government ID unless a mediator explicitly requests a specific document through the evidence request flow.
- **Minimum roster data.** The coordinator's pilot roster holds name, role, contact channel, and wallet address only.

---

## 7. Dispute escalation

### 7.1 When to open a dispute

Open a dispute when:

- The goods delivered do not match the trade offer.
- The buyer has confirmed delivery but funds have not been released within the expected window.
- The farmer has delivered but the buyer is unresponsive.
- A wallet address mismatch is detected before funding.
- Any party is asked for a seed phrase or private key.

Do **not** open a dispute for questions that the coordinator can answer (how to connect a wallet, how to submit PoD). Those go to the coordinator first.

### 7.2 How to open a dispute

1. From the trade screen, select **Open dispute** and choose the reason that best matches the problem.
2. Attach only the evidence the form requests. Do not attach extra personal data.
3. Submit. The trade moves to the disputed state and a mediator is assigned.

### 7.3 Mediator quorum for high-value trades

High-value trades require a mediator quorum, as implemented in `mediatorQuorum.service.ts`. Participants are told:

- A high-value dispute will involve more than one mediator.
- Resolution may take longer than a standard dispute.
- Participants should not contact mediators directly; all communication goes through the dispute thread.

### 7.4 Evidence requests

- A mediator may send an evidence request through the dispute thread. Participants respond **only** through that thread.
- Participants upload only what the request asks for, following `docs/evidence-data-lifecycle.md`.
- If a request appears to ask for a seed phrase, private key, or unrelated personal data, the participant must decline and report it to the coordinator immediately.

---

## 8. Completion point

The session is **complete** when the participant has, in the pilot environment:

1. Created or accepted a trade offer with only the required fields.
2. Connected a test wallet through the app's wallet connect flow and verified the address.
3. Funded the trade (buyer) or marked delivery and submitted a PoD (farmer).
4. Confirmed delivery (buyer) and observed the trade move to release.
5. Opened a dispute on the deliberately broken trade and responded to an evidence request.
6. Correctly stated, without prompting, that they will never share a seed phrase or private key and will verify addresses before funding.

The coordinator records completion on the checklist in Section 9 and signs off in Section 10.

---

## 9. Pilot-ready participant checklist

Copy this checklist per participant. Tick each item only when the participant has demonstrated it.

- [ ] Participant confirmed eligibility under the README cooperative eligibility rules.
- [ ] Participant can explain their role (farmer or buyer) and the coordinator's role.
- [ ] Participant created or accepted a trade offer using only the required fields.
- [ ] Participant connected a test wallet through the app's wallet connect flow.
- [ ] Participant verified the wallet address before funding.
- [ ] Participant completed their side of the trade (fund / deliver with PoD).
- [ ] Participant confirmed delivery and observed the release stage.
- [ ] Participant opened a dispute on the broken trade and responded to an evidence request.
- [ ] Participant stated the wallet safety rules: never share seed phrases or private keys; verify addresses; use the app's wallet connect flow only.
- [ ] Participant stated the privacy rules: only required trade fields; evidence handled per `docs/evidence-data-lifecycle.md`; no secrets in evidence.
- [ ] Participant stated when and how to open a dispute, and that high-value disputes use a mediator quorum.
- [ ] Participant knows to report any request for a seed phrase or private key to the coordinator immediately.

---

## 10. Facilitator sign-off

- [ ] Session delivered on: `____________________`
- [ ] Pilot scenario used: `____________________`
- [ ] Participants completed: `____ / ____`
- [ ] No participant shared a seed phrase or private key during the session.
- [ ] No unnecessary personal data was collected during the session.
- [ ] Any issues found are logged in the pilot issue tracker with the `pilot` label.

**Facilitator name:** `____________________`
**Signature / date:** `____________________`

---

## 11. References

- README — cooperative eligibility, wallet safety, mediator responsibilities, escalation expectations.
- `docs/evidence-data-lifecycle.md` — evidence retention, access, and deletion.
- `mediatorQuorum.service.ts` — mediator quorum rules for high-value trades.
- Trade lifecycle routes and validation helpers in the Pilot area — do not duplicate their rules in training materials; link to them.