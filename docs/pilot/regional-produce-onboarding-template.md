# Regional Produce Onboarding Template

> **Pilot document — innov8**  
> Issue: #735 · Area: Pilot  
> Status: Template (copy this file per cooperative, e.g. `docs/pilot/onboarding/<coop-slug>.md`, and fill in the bracketed fields).

This template walks a regional produce cooperative through onboarding onto innov8: confirming eligibility, assigning responsibilities, setting up wallets safely, publishing a reusable trade template, and verifying that a participant can complete a template-based trade **without sharing secrets or unnecessary personal data**.

It follows the safeguards described in the repository `README.md` (cooperative eligibility, wallet safety, mediator responsibilities, and escalation expectations). Where this template and the README differ, the README wins — please open an issue so the template can be corrected.

---

## 1. Cooperative profile (fill in)

| Field | Value |
| --- | --- |
| Cooperative legal name | `[e.g. Example Regional Produce Cooperative]` |
| Region / catchment | `[e.g. County / province / district]` |
| Primary produce categories | `[e.g. leafy greens, root vegetables, orchard fruit]` |
| Coordinator (name, role) | `[Name — Coordinator]` |
| Coordinator contact (platform handle / email) | `[handle or role mailbox — avoid personal addresses]` |
| Pilot start date | `[YYYY-MM-DD]` |
| Pilot review date | `[YYYY-MM-DD]` |
| Template ID / slug | `[e.g. rp-leafy-greens-v1]` |
| Mediator assigned | `[Name / handle — see §7]` |

---

## 2. Cooperative eligibility (per README)

Before onboarding, the coordinator confirms the cooperative meets the README's cooperative eligibility rules. Record evidence for each item; do not paste identity documents or personal data into this file — record only the reference/date of verification.

- [ ] Cooperative is a registered or otherwise recognized producer group in its region — evidence ref: `[registry / certificate ref]`
- [ ] Cooperative has at least `[N]` participating producer members — count: `[N]`
- [ ] A named coordinator is authorized to act for the cooperative on the platform — authorization ref: `[resolution / letter ref]`
- [ ] Cooperative accepts the platform's dispute-escalation process (§7) and mediator role
- [ ] Cooperative confirms it will not ask participants to share wallet secrets, seed phrases, or private keys with the cooperative or coordinator
- [ ] Cooperative confirms data-minimization expectations (§6) are understood by the coordinator

**Eligibility decision:** `[Approved / Approved with conditions / Not approved]` — decided by `[reviewer]` on `[YYYY-MM-DD]`.

---

## 3. Responsibilities

### 3.1 Coordinator responsibilities

The coordinator is the cooperative's single point of contact for the pilot and is accountable for the following:

1. **Eligibility & records** — maintain the eligibility evidence in §2 and notify the platform team of material changes (membership, authorization, region).
2. **Participant onboarding** — invite participants, share this template and the README guidance, and confirm each participant completes §8 before their first trade.
3. **Template stewardship** — create and maintain the cooperative's trade template(s) (§5) using `TradeTemplateService` and `createTradeTemplateSchema`; keep amounts, loss allocations, and delivery terms accurate for the region.
4. **Wallet safety coaching** — explain that each participant controls their own wallet and that **no one — coordinator, platform staff, or mediator — should ever ask for a seed phrase, private key, or wallet password**. Report any such request immediately.
5. **Dispute triage** — receive participant concerns, encourage direct resolution first, and escalate to the assigned mediator (§7) when direct resolution fails.
6. **Data minimization** — collect only the minimum information needed to run the pilot (§6); never store participant secrets or unnecessary personal data in shared documents, chat, or spreadsheets.
7. **Pilot reporting** — report onboarding completion and any blockers at the pilot review date.

### 3.2 Participant responsibilities

Each participating producer/buyer is responsible for:

1. **Own wallet custody** — create and back up their own Stellar wallet; keep the secret key offline and private. The participant is the only person who should ever see their secret key.
2. **Accurate profile data** — provide only the minimum profile information requested (display name / cooperative member reference, public Stellar address, contact handle). Do not volunteer government IDs, home addresses, or financial account details unless a specific, documented requirement asks for them.
3. **Template-based trades** — use the cooperative's published trade template (§5) for pilot trades so terms are consistent and auditable.
4. **Funding safety** — fund escrow/trade amounts only through the platform's documented flow, verify the counterparty's public address before confirming, and never send funds to an address shared outside the platform flow.
5. **Dispute conduct** — raise concerns promptly with the counterparty and coordinator; cooperate with the mediator if escalated (§7).
6. **Completion confirmation** — confirm delivery/receipt per the template terms so the trade can be marked complete (§8).

### 3.3 Platform / mediator responsibilities (reference)

- Platform staff support onboarding, template configuration, and technical issues; they do **not** request secrets.
- The assigned mediator handles escalated disputes per the README's mediator responsibilities and escalation expectations (§7).

---

## 4. Wallet setup and funding safety

### 4.1 Wallet setup (per participant)

- [ ] Participant creates a Stellar wallet using a supported wallet app (or the platform's documented onboarding flow).
- [ ] Participant records their **public address** (`G...`) for use in the trade template and profile.
- [ ] Participant backs up their **secret key** offline. The secret key is **never** shared with the coordinator, platform staff, mediator, or any chat channel.
- [ ] Participant verifies they can view their public address and balance.
- [ ] Participant confirms the public address they will use for pilot trades: `[G... address — public, safe to record]`

> **Safety rule:** No legitimate onboarding step requires a seed phrase, secret key, wallet password, or one-time code from a wallet. If anyone requests one, stop and report it to the coordinator and the platform team immediately.

### 4.2 Funding safety

- [ ] Participant understands that trade funds move only through the platform's documented escrow/trade flow.
- [ ] Participant understands the template's amounts are **money strings** (see §5.2) and match the agreed produce quantity and price.
- [ ] Participant verifies the counterparty's public address inside the platform before confirming a trade.
- [ ] Participant knows how to check trade status and when funds are released.
- [ ] Participant knows the dispute path (§7) if delivery or payment does not match the template terms.

### 4.3 Coordinator wallet-safety briefing (deliver before first trade)

- [ ] Briefed: never share secrets; platform never asks for them.
- [ ] Briefed: verify addresses in-platform; ignore off-platform payment requests.
- [ ] Briefed: how to report suspected fraud or secret requests.
- [ ] Briefed: dispute escalation contacts (§7).

---

## 5. Trade template usage

The cooperative publishes one or more reusable trade templates so pilot trades use consistent terms. Templates are created and managed through `TradeTemplateService` and validated with `createTradeTemplateSchema`.

### 5.1 Template fields to agree (fill in)

| Field | Value / guidance |
| --- | --- |
| Template name | `[e.g. Leafy Greens — Weekly Lot]` |
| Produce description | `[e.g. mixed leafy greens, washed, crated]` |
| Unit & quantity | `[e.g. 20 kg crates × 10]` |
| Price per unit (money string) | `[e.g. "12.50"]` — see §5.2 |
| Total amount (money string) | `[e.g. "125.00"]` — see §5.2 |
| Currency / asset | `[e.g. USDC / XLM — per platform config]` |
| Seller Stellar address | `[G... valid Stellar public address]` |
| Buyer loss allocation (`buyerLossBps`) | `[e.g. 5000]` |
| Seller loss allocation (`sellerLossBps`) | `[e.g. 5000]` |
| Delivery window | `[e.g. within 48h of trade confirmation]` |
| Delivery / handover terms | `[e.g. cooperative depot pickup, signed receipt]` |
| Dispute window | `[e.g. 72h after delivery confirmation]` |

### 5.2 Validation constraints (`createTradeTemplateSchema`)

When creating the template, confirm all of the following — the schema rejects templates that violate them:

- [ ] **Seller address** is a valid Stellar public address (starts with `G`, correct length/checksum). Never enter a secret key (`S...`) in any address field.
- [ ] **Amounts are money strings**, not floating-point numbers (e.g. `"125.00"`, not `125.0`). Use the platform's money-string format and the correct decimal precision for the asset.
- [ ] **Loss allocations sum to 10000 bps**: `buyerLossBps + sellerLossBps = 10000` (100%). Example: `5000 + 5000`, or `3000 + 7000`. Confirm the split reflects the cooperative's agreed risk sharing.
- [ ] All required fields are present and non-empty; optional fields are omitted rather than left blank.
- [ ] Template is saved via `TradeTemplateService` and the resulting template ID is recorded in §1.

### 5.3 Using the template in a trade

- [ ] Participant selects the cooperative's template when creating a trade (no ad-hoc terms during the pilot unless approved by the coordinator).
- [ ] Participant confirms the counterparty address and total amount shown by the platform match the template.
- [ ] Participant confirms the trade through the platform flow; funds move only via the documented escrow/trade mechanism.
- [ ] Delivery is confirmed per the template's delivery terms; the trade is marked complete (§8).

---

## 6. Privacy and data-minimization rules

Apply to every document, chat, spreadsheet, and form used during onboarding:

- **Collect the minimum.** Only: display name or cooperative member reference, public Stellar address, contact handle, and the trade/template fields in §5. Do not collect government IDs, dates of birth, home addresses, bank details, or health information for the pilot.
- **Never collect secrets.** No seed phrases, secret keys, wallet passwords, or one-time codes — in any channel, ever.
- **Public vs. private.** Public Stellar addresses are safe to share for trades; secret keys are not. Treat contact details as private to the pilot group.
- **Storage.** Keep filled-in onboarding records in the cooperative's approved pilot location with access limited to the coordinator and platform pilot lead. Do not paste personal data into public issues, PRs, or chat.
- **Retention.** Delete onboarding working notes after the pilot review unless the README or platform policy requires retention; record only verification references, not underlying documents.
- **Sharing.** Share this template and the README guidance with participants; do not share one participant's data with another beyond what a trade requires (counterparty public address and trade terms).
- **Incident reporting.** If personal data or a secret is accidentally shared, report it to the platform pilot lead immediately and rotate any exposed wallet.

---

## 7. Dispute-escalation contacts

Follow the README's dispute-escalation expectations: attempt direct resolution first, then involve the coordinator, then the assigned mediator.

| Stage | Who | Contact | When to use |
| --- | --- | --- | --- |
| 1. Direct resolution | Buyer & seller | In-platform trade thread | Any mismatch in quantity, quality, or delivery timing |
| 2. Coordinator triage | Cooperative coordinator | `[handle / role mailbox]` | Direct resolution fails within `[e.g. 24h]` |
| 3. Mediator | Assigned mediator | `[mediator handle / role mailbox]` | Coordinator cannot resolve, or either party requests mediation |
| 4. Platform safety | Platform pilot lead | `[pilot lead handle / role mailbox]` | Suspected fraud, secret requests, or safety incidents |

- [ ] Mediator assigned and confirmed: `[name / handle]`
- [ ] Participants given the escalation table before their first trade
- [ ] Dispute window recorded in the template (§5.1): `[e.g. 72h]`
- [ ] Coordinator knows to preserve trade records (template ID, trade ID, delivery confirmation) for mediation

> **Reminder:** Escalation never requires sharing wallet secrets. Mediators and platform staff review trade records and public addresses only.

---

## 8. Onboarding completion point

Onboarding is **complete** for a participant when all of the following are true:

1. Eligibility confirmed for the cooperative (§2) and the participant is listed as an active member.
2. Participant has a wallet with a recorded **public** address and has confirmed they hold their secret key privately (§4.1).
3. Participant has completed the wallet-safety briefing (§4.3) and knows the dispute contacts (§7).
4. Participant has reviewed this template and the README guidance.
5. The cooperative's trade template is published via `TradeTemplateService` and passes `createTradeTemplateSchema` validation (§5.2).
6. Participant has completed **at least one template-based trade** end-to-end — or, for a dry run, has walked through template selection and confirmation with the coordinator without moving funds — and confirmed delivery/receipt per the template terms.

**Onboarding is complete for the cooperative** when the coordinator confirms every active pilot participant meets items 1–6 and records the completion date: `[YYYY-MM-DD]`.

---

## 9. Fill-in checklist (coordinator)

Copy this checklist into the cooperative's onboarding record and tick items as they are completed.

- [ ] §1 Cooperative profile filled in
- [ ] §2 Eligibility evidence recorded and decision made
- [ ] §3.1 Coordinator responsibilities acknowledged
- [ ] §3.2 Participant responsibilities shared with all participants
- [ ] §4.1 Wallet setup completed for each participant (public addresses recorded)
- [ ] §4.2 Funding safety briefing delivered
- [ ] §4.3 Coordinator wallet-safety briefing delivered
- [ ] §5.1 Template fields agreed and recorded
- [ ] §5.2 Template created via `TradeTemplateService` and validated by `createTradeTemplateSchema`
- [ ] §6 Privacy rules shared; no secrets or unnecessary personal data collected
- [ ] §7 Mediator assigned and escalation table shared
- [ ] §8 Completion point met for each participant; cooperative completion date recorded
- [ ] Pilot review scheduled for `[YYYY-MM-DD]`

---

## 10. Pilot-ready verification checklist

Use this checklist to confirm a participant can complete a template-based trade **without sharing secrets or unnecessary personal data**. Run it with a representative pilot scenario (e.g. one buyer, one seller, one produce lot) before declaring the cooperative pilot-ready.

**Scenario setup**
- [ ] Representative scenario chosen: `[buyer]` buys `[quantity]` of `[produce]` from `[seller]` using template `[template ID]`
- [ ] Both parties have completed §8 items 1–5

**Secrets and privacy**
- [ ] No step in the walkthrough asked for a seed phrase, secret key, wallet password, or one-time code
- [ ] No step asked for government ID, home address, bank details, or other unnecessary personal data
- [ ] Only public Stellar addresses and trade/template fields were exchanged
- [ ] Onboarding notes contain verification references only, not underlying personal documents

**Template and trade**
- [ ] Template selected from the cooperative's published templates (no ad-hoc terms)
- [ ] Seller address shown is a valid Stellar public address (`G...`)
- [ ] Amounts displayed as money strings matching §5.1
- [ ] `buyerLossBps + sellerLossBps = 10000` confirmed on the template
- [ ] Counterparty address and total verified in-platform before confirmation
- [ ] Trade confirmed through the documented escrow/trade flow
- [ ] Delivery confirmed per template terms and trade marked complete

**Escalation and regression**
- [ ] Participant can locate the dispute-escalation contacts (§7) without help
- [ ] Coordinator can describe the escalation path (direct → coordinator → mediator → platform safety)
- [ ] Existing behavior outside this workflow is unchanged (no changes to unrelated trade, wallet, or dispute flows)
- [ ] Any issue found during the walkthrough is logged with an owner and target date

**Sign-off**

| Role | Name / handle | Date |
| --- | --- | --- |
| Coordinator | `[name]` | `[YYYY-MM-DD]` |
| Platform pilot lead | `[name]` | `[YYYY-MM-DD]` |
| Mediator (notified) | `[name]` | `[YYYY-MM-DD]` |

---

## 11. Operational notes

- **Where templates live:** created and updated through `TradeTemplateService`; validation rules are defined by `createTradeTemplateSchema`. Do not hand-edit template records outside the service.
- **Configuration:** currency/asset, escrow settings, and dispute windows follow platform configuration; record any cooperative-specific values in §5.1.
- **Changes during the pilot:** template changes create a new template version/slug (e.g. `rp-leafy-greens-v2`) rather than editing a template already used in a trade, so trade records remain auditable.
- **Support:** direct pilot questions to the platform pilot lead listed in §7; report suspected secret requests or fraud immediately.
- **Review:** at the pilot review date, the coordinator reports onboarding completion, trade count, disputes (if any), and blockers.

---

*Template version: 1.0 · Maintained under `docs/pilot/` · See `README.md` for cooperative eligibility, wallet safety, mediator responsibilities, and escalation expectations.*