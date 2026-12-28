# Settlement Funnel Metric Definitions

**Status:** Active
**Version:** 1.0.0
**Owner:** Data
**Related issue:** #747

## 1. Purpose

This document is the versioned catalog of the **settlement funnel** metrics used to measure trade completion, settlement outcomes, and pilot progress in innov8.

The catalog exists so that:

- Product, operations, and support teams read the same numbers the same way.
- Every metric has a single, written definition (inputs, formula, grain, owner).
- Metrics can be computed from existing domain data without exposing personal data or secrets.
- Changes to a definition are versioned and traceable.

## 2. Intended users

| User | How they use the catalog |
| --- | --- |
| Product / pilot leads | Track pilot progress against the funnel stages and decide whether to expand, pause, or adjust the pilot. |
| Operations / support | Understand where trades stall (e.g. awaiting settlement, disputed, expired) and prioritize interventions. |
| Engineering | Implement and test metric queries against the definitions here; reuse existing domain rules rather than re-deriving them. |
| Data / analytics | Build dashboards and reports; own the versioning and change log of this catalog. |

## 3. Terminology

Consistent terms are used throughout. Where an existing domain rule or enum already defines a state, the metric uses that state name verbatim.

| Term | Meaning |
| --- | --- |
| **Trade** | A single exchange agreement between a buyer and a seller for one or more items. Identified by `trade_id`. |
| **Trade lifecycle** | The ordered set of trade states from creation to a terminal state. |
| **Terminal trade state** | A state after which the trade no longer progresses: `completed`, `cancelled`, `expired`. |
| **Settlement** | The movement of funds and/or items that fulfills a trade. A trade may have zero or more settlement attempts. |
| **Settlement attempt** | One execution of the settlement process for a trade. Identified by `settlement_id` and linked to `trade_id`. |
| **Settlement outcome** | The result of a settlement attempt: `succeeded`, `failed`, `pending`, `reversed`. |
| **Dispute** | A formal disagreement raised on a trade that pauses or alters settlement. Identified by `dispute_id`. |
| **Refund** | A return of funds to the buyer, in whole or in part, linked to a trade and/or settlement. |
| **Expiry** | Automatic termination of a trade that was not completed within its allowed window. |
| **Cancellation** | Explicit termination of a trade by a participant before completion. |
| **Funnel stage** | A named step in the settlement funnel (see §5). |
| **Cohort** | The set of trades created in a given period (default: calendar week, UTC), used as the denominator for funnel rates. |
| **Observation window** | The fixed period after cohort creation during which funnel events are counted (default: 14 days). |

> **Note:** State names above mirror the existing trade and settlement domain enums. If an enum changes, this catalog must be updated in the same change (see §9).

## 4. Inputs and data sources

All metrics are derived from existing domain records. No new collection is introduced.

| Input | Source | Key fields used | Notes |
| --- | --- | --- | --- |
| Trades | Trade store | `trade_id`, `created_at`, `state`, `terminal_state_at`, `buyer_id`, `seller_id` | Participant IDs are used only for joins and de-duplication, never for reporting dimensions. |
| Settlement attempts | Settlement store | `settlement_id`, `trade_id`, `attempted_at`, `outcome`, `failure_reason_code` | `failure_reason_code` is a bounded enum, not free text. |
| Disputes | Dispute store | `dispute_id`, `trade_id`, `opened_at`, `resolved_at`, `resolution` | |
| Refunds | Refund store | `refund_id`, `trade_id`, `settlement_id`, `created_at`, `amount_minor`, `currency` | Amounts are in minor units with currency; no card or bank details are read. |
| Expiry / cancellation events | Trade lifecycle events | `trade_id`, `event_type`, `occurred_at` | `event_type` ∈ {`expired`, `cancelled`}. |

**Data minimization:** Metrics read only identifiers, timestamps, state enums, reason codes, and amounts. They do **not** read names, addresses, contact details, payment instrument data, or any secret/token material. Reports are aggregated at cohort level; no metric in this catalog is reported at individual participant level.

## 5. Funnel stages

The settlement funnel has five stages. A trade is counted in a stage if it reached that stage at least once within the observation window.

1. **Created** — trade record exists (`created_at` within cohort).
2. **Settlement initiated** — at least one settlement attempt exists for the trade.
3. **Settlement succeeded** — at least one settlement attempt has outcome `succeeded`.
4. **Settled without dispute** — stage 3 reached and no dispute was opened on the trade within the observation window.
5. **Completed** — trade reached terminal state `completed`.

Trades that end in `cancelled` or `expired`, or that have an open dispute, leave the funnel at the stage they reached; they are still counted in the denominators of the stages they reached.

## 6. Metric catalog

Each metric has a stable ID, a formula, a grain, and an owner. Formulas reference the inputs in §4 and the stages in §5.

### M1 — Trade creation volume
- **Definition:** Count of trades created in the cohort.
- **Formula:** `count(distinct trade_id where created_at in cohort)`
- **Grain:** Cohort (week, UTC).
- **Outcome measured:** Pilot activity volume.

### M2 — Settlement initiation rate
- **Definition:** Share of cohort trades that reached stage 2.
- **Formula:** `count(distinct trade_id in stage 2) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Whether trades progress to settlement.

### M3 — Settlement success rate
- **Definition:** Share of cohort trades that reached stage 3.
- **Formula:** `count(distinct trade_id in stage 3) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Settlement reliability.

### M4 — Settlement attempt success rate
- **Definition:** Share of settlement attempts with outcome `succeeded`.
- **Formula:** `count(settlement_id where outcome = 'succeeded') / count(settlement_id)`
- **Grain:** Cohort (by trade creation week).
- **Outcome measured:** Per-attempt reliability; complements M3.

### M5 — Settlement failure reason mix
- **Definition:** Distribution of `failure_reason_code` across failed settlement attempts.
- **Formula:** `count(settlement_id where outcome = 'failed') grouped by failure_reason_code / count(settlement_id where outcome = 'failed')`
- **Grain:** Cohort.
- **Outcome measured:** Dominant failure modes for operations triage.

### M6 — Dispute rate
- **Definition:** Share of cohort trades with a dispute opened within the observation window.
- **Formula:** `count(distinct trade_id with dispute opened in window) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Trust and quality signal.

### M7 — Refund rate
- **Definition:** Share of cohort trades with at least one refund created within the observation window.
- **Formula:** `count(distinct trade_id with refund created in window) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Post-settlement reversal signal.

### M8 — Expiry / cancellation rate
- **Definition:** Share of cohort trades that reached terminal state `expired` or `cancelled`.
- **Formula:** `count(distinct trade_id where terminal_state in ('expired','cancelled')) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Drop-off before completion.

### M9 — End-to-end completion rate
- **Definition:** Share of cohort trades that reached stage 5.
- **Formula:** `count(distinct trade_id in stage 5) / count(distinct trade_id in stage 1)`
- **Grain:** Cohort.
- **Outcome measured:** Primary pilot progress outcome.

### M10 — Median time to settlement
- **Definition:** Median elapsed time from trade creation to first successful settlement.
- **Formula:** `median(first_succeeded_at - created_at)` over trades in stage 3.
- **Grain:** Cohort.
- **Outcome measured:** Settlement speed.

> **Rounding and suppression:** Rates are reported to one decimal place. Any cell with a denominator below the configured minimum cohort size (default `10`) is suppressed and shown as `—` to avoid re-identification.

## 7. Measurable outcomes

The catalog supports three decisions:

1. **Pilot progress** — M1, M9, and M10 show whether trades complete end-to-end and how quickly.
2. **Settlement health** — M2, M3, M4, and M5 show where settlement fails and why.
3. **Trust and reversals** — M6, M7, and M8 show disputes, refunds, and drop-off.

Each metric has a target band agreed per pilot; targets are configured operationally (see §8) and are not hard-coded in this document.

## 8. Operational configuration

| Setting | Default | Description |
| --- | --- | --- |
| `SETTLEMENT_FUNNEL_COHORT` | `week` | Cohort granularity (`day`, `week`, `month`), UTC. |
| `SETTLEMENT_FUNNEL_WINDOW_DAYS` | `14` | Observation window after cohort creation. |
| `SETTLEMENT_FUNNEL_MIN_COHORT_SIZE` | `10` | Minimum denominator before a rate is reported; below this, cells are suppressed. |
| `SETTLEMENT_FUNNEL_TARGETS` | per pilot | Target bands for M3, M6, M7, M9. |

Configuration is read from the existing operational config mechanism; no new secret or credential is required. Changing a default requires updating this document and the change log (§9).

## 9. Versioning and change log

Metric IDs (M1–M10) are stable. A change to a formula, input, or grain is a **minor** version bump; removing or redefining a metric is a **major** version bump. State-enum changes in the domain must be reflected here in the same change.

| Version | Date | Change |
| --- | --- | --- |
| 1.0.0 | — | Initial catalog: M1–M10, terminology, privacy notes, validation scenarios. |

## 10. Validation scenarios

Representative lifecycle cases used to validate the catalog. Each scenario states the expected stage membership and metric effect.

### S1 — Successful settlement (happy path)
- **Setup:** Trade created; one settlement attempt; outcome `succeeded`; no dispute; trade reaches `completed` within the window.
- **Expected:** Counted in stages 1–5. M2, M3, M9 include it in numerator and denominator. M4 counts one succeeded attempt. M6, M7, M8 do not count it.

### S2 — Settlement failure then retry success
- **Setup:** Trade created; first attempt `failed` (reason code set); second attempt `succeeded`; trade `completed`.
- **Expected:** Counted in stages 1–5. M4 denominator 2, numerator 1. M5 includes the failed attempt under its reason code. M3 and M9 count the trade once.

### S3 — Dispute opened
- **Setup:** Trade created; settlement `succeeded`; dispute opened within window; trade not `completed`.
- **Expected:** Counted in stages 1–3, **not** stage 4 or 5. M6 counts it. M3 counts it; M9 does not.

### S4 — Refund after settlement
- **Setup:** Trade created; settlement `succeeded`; refund created within window; trade `completed`.
- **Expected:** Counted in stages 1–5. M7 counts it. M3 and M9 count it.

### S5 — Expiry
- **Setup:** Trade created; no settlement attempt; trade reaches terminal state `expired` within window.
- **Expected:** Counted in stage 1 only. M8 counts it. M2, M3, M9 do not.

### S6 — Cancellation
- **Setup:** Trade created; settlement initiated but not succeeded; trade reaches terminal state `cancelled`.
- **Expected:** Counted in stages 1–2. M8 counts it. M3 and M9 do not.

### S7 — Settlement reversed
- **Setup:** Trade created; settlement `succeeded`; later settlement outcome `reversed` within window.
- **Expected:** Counted in stages 1–3. M4 counts the succeeded and reversed attempts separately. M3 counts the trade (stage 3 reached); M9 depends on terminal state.

### S8 — Small cohort suppression
- **Setup:** Cohort with fewer trades than `SETTLEMENT_FUNNEL_MIN_COHORT_SIZE`.
- **Expected:** Rates suppressed (`—`); counts still reported if allowed by policy.

### S9 — Regression: no personal data in output
- **Setup:** Run all metrics over a cohort containing participant records with names, addresses, and contact details.
- **Expected:** Output contains only aggregated counts/rates and bounded enums; no participant identifiers, names, addresses, contact details, or secret material appear.

### S10 — Regression: terminology consistency
- **Setup:** Compare metric state names against the domain enums.
- **Expected:** Every state name in §3 and §5 matches the domain enum verbatim; a mismatch fails validation.

## 11. Assumptions and open questions

- Cohort default is calendar week (UTC); confirm with pilot leads whether a rolling 7-day window is preferred.
- Observation window default of 14 days assumes settlement completes within that period; revisit if M10 shows longer tails.
- Target bands are pilot-specific and intentionally not fixed in this document.
</｜｜DSML｜｜ parameter>
</｜｜DSML｜｜ invoke>
</｜｜DSML｜｜ calls>