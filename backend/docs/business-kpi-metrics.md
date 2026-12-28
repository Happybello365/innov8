# Business KPI Metrics Catalog

> Addresses issue #232 — product funnel analytics instrumentation.
> Addresses issue #749 — cooperative-level activity dashboard.
> Addresses issue #750 — farmer payout time distribution report.
> Addresses issue #748 — trade completion event taxonomy.

## Overview

The backend exposes two classes of metrics via the OTel → Prometheus pipeline
(scraped on `PROMETHEUS_PORT`, default **9464**):

1. **Infrastructure / Stellar metrics** — already defined in `lib/metrics.ts`
   (Stellar RPC call latency, transaction outcomes, reconciliation drift, etc.)
2. **Product-funnel / KPI metrics** (this document) — cardinality-safe counters
   and histograms covering the escrow trade lifecycle so leadership, on-call,
   and roadmap decisions have quantitative product health visibility.

---

## Trade Completion Event Taxonomy

> Addresses issue #748. This taxonomy is the single source of truth for how
trade completion and settlement outcomes are named and measured.

### Intended users

- **Product / pilot leads** — track pilot progress and completion rates.
- **On-call / SRE** — detect dispute spikes and settlement regressions.
- **Finance / ops** — reconcile released vs. refunded value.

### Inputs

- On-chain escrow events (`TradeCreated`, `TradeFunded`, `DeliveryConfirmed`,
  `FundsReleased`, `DisputeInitiated`, refund confirmations) consumed by
  `eventHandlers.ts`.
- Backend lifecycle transitions (`TradeService.createPendingTrade()`,
  `TradeExpiryService.sweepExpiredTrades()`).
- Amounts expressed as integer **USDC cents** (1 USDC = 100 cents).

### Measurable outcome

A trustworthy, low-cardinality measure of **trade completion** (released vs.
refunded) and **settlement outcome** (happy path vs. dispute/expiry) that
supports pilot-progress reporting without exposing personal data.

### Canonical terminology

| Term | Definition |
|---|---|
| **Trade** | An escrow agreement between buyer and seller. |
| **Completion** | A trade reaching a terminal settlement state (`released` or `refunded`). |
| **Settlement outcome** | The terminal resolution: `released` (happy path) or `refunded` (expiry/dispute for buyer). |
| **Dispute** | A funded trade escalated for resolution before settlement. |
| **Expiry** | A trade that reached its deadline before delivery and was swept. |

Use these terms consistently across metrics, logs, and dashboards. Never emit
`tradeId`, buyer/seller addresses, or any PII as metric labels — keep
entity-level detail in structured logs only.

### Completion event mapping

| Lifecycle event | Metric | Terminal? |
|---|---|---|
| `created` | `amana_trades_total{event="created"}` | No |
| `funded` | `amana_trades_total{event="funded"}` | No |
| `delivered` | `amana_trades_total{event="delivered"}` | No |
| `released` | `amana_trades_total{event="released"}` + `amana_trade_time_to_release_ms{outcome="released"}` | Yes |
| `refunded` | `amana_trades_total{event="refunded"}` + `amana_trade_time_to_release_ms{outcome="refunded"}` | Yes |
| `disputed` | `amana_trades_total{event="disputed"}` | No |
| `expired` | `amana_trades_total{event="expired"}` | No (routes to refund) |
| `cancelled` | `amana_trades_total{event="cancelled"}` | Yes |

### Validation scenarios

**Successful lifecycle**
1. `created → funded → delivered → released` — increments each counter once;
   `time_to_release{outcome="released"}` records settlement latency; GMV
   histogram records released value.

**Failure / alternate lifecycles**
1. `created → expired → refunded` — `expired` counter increments on sweep;
   `refunded` counter and `time_to_release{outcome="refunded"}` record the
   terminal refund; no fee charged.
2. `created → funded → disputed → refunded` — `disputed` counter increments;
   terminal `refunded` recorded with dispute-split value.
3. `created → cancelled` — `cancelled` counter increments; no settlement
   latency recorded.

Regression: existing `amana_trades_total{event}` values and cardinality
limits (8 `event` values, 2 `outcome` values) must remain unchanged.

### Operational configuration

- Metrics are scraped on `PROMETHEUS_PORT` (default **9464**).
- Recording rules and alerts (dispute rate, settlement SLOs) are defined in
  the sections below.
- No additional configuration is required to emit the taxonomy; it reuses the
  existing `amana_trades_total` and `amana_trade_time_to_release_ms` metrics.

---

## Metric Catalog

### `amana_trades_total{event}`

| Label value | Triggered by | Source |
|---|---|---|
| `created` | `TradeService.createPendingTrade()` (DB-side), also `handleTradeCreated` (on-chain confirm) | `trade.service.ts`, `eventHandlers.ts` |
| `funded` | `handleTradeFunded` on-chain event | `eventHandlers.ts` |
| `delivered` | `handleDeliveryConfirmed` on-chain event | `eventHandlers.ts` |
| `released` | `handleFundsReleased` on-chain event | `eventHandlers.ts` |
| `disputed` | `handleDisputeInitiated` on-chain event | `eventHandlers.ts` |
| `expired` | `TradeExpiryService.sweepExpiredTrades()` | `tradeExpiry.service.ts` |
| `cancelled` | (reserved for manual cancellation) | — |
| `refunded` | (reserved for explicit on-chain refund confirmation) | — |

**Funnel**: `created → funded → delivered → released` (success path)  
**Failure paths**: `created → expired`, `funded → disputed`

**Prometheus recording rule** (add to your `rules.yml`):
```yaml
# Dispute rate over trailing 1-hour window
- record: job:amana_dispute_rate:1h
  expr: |
    rate(amana_trades_total{event="disputed"}[1h])
    /
    rate(amana_trades_total{event="funded"}[1h])
```

**Dispute-spike alert** (Alertmanager):
```yaml
- alert: TradeDisputeRateSpike
  expr: job:amana_dispute_rate:1h > 0.10   # >10% dispute rate
  for: 15m
  labels:
    severity: warning
  annotations:
    summary: "Dispute rate >10% over the last hour"
    runbook: "docs/runbooks/dispute-spike.md"
```

---

### `amana_trade_time_to_fund_ms` (Histogram)

Time from a trade entering `CREATED` status to becoming `FUNDED`, in
milliseconds. Useful for tracking how quickly buyers fund their escrow after
creating a trade.

**Labels**: none (single dimension; add `network` if you run multi-network).

**Suggested SLO**: p95 < 120 000 ms (2 minutes).

---

### `amana_trade_time_to_release_ms{outcome}` (Histogram)

Time from escrow `FUNDED` to final settlement, in milliseconds.

| `outcome` label | Meaning |
|---|---|
| `released` | Funds released to seller — happy path |
| `refunded` | Funds returned to buyer — expired or dispute resolved for buyer |

**Suggested SLO**: p50 < 3 600 000 ms (1 hour), p95 < 86 400 000 ms (24 hours).

**Dashboard panel**: plot both `outcome` streams together to visualise
settlement speed split by resolution type.

---

### `amana_trade_gmv_usdc_cents` (Histogram)

Gross merchandise value per completed/released trade, expressed in **USDC
cents** (amount × 100, integer). Using cents keeps histogram bucket arithmetic
integer-safe while preserving sub-dollar precision.

**Labels**: `outcome` (same values as `time_to_release`).

**To get total GMV in USD**:
```promql
sum(increase(amana_trade_gmv_usdc_cents_sum[24h])) / 100
```

This is a *proxy* metric — it reflects the value of trades that completed
their on-chain release, which may lag the wall-clock business day. Use it
alongside `amana_trades_total{event="released"}` for a daily count + volume
report.

---

### `amana_dispute_rate_anomalies_total{outcome}` (Counter)

Incremented each time the application-level dispute-rate check detects an
anomaly (i.e., the rolling dispute rate exceeds a threshold). This is the
*detection event* counter — the actual rate calculation lives in a Prometheus
recording rule above. Pair with an Alertmanager rule to page on consecutive
detections.

---

## Cooperative-Level Activity Dashboard

> Addresses issue #749 — cooperative-level activity dashboard.

### Intended users

- **Cooperative administrators** — monitor trade completion, settlement
  outcomes, and pilot progress for their cooperative.
- **Operations / support staff** — spot stalled trades and dispute spikes
  early.
- **Programme leads** — track pilot progress against measurable outcomes.

### Inputs

All inputs come from the existing low-cardinality metrics above. No new
per-entity labels are introduced; cooperative scoping is applied at query time
via the cooperative identifier already present in structured logs and the
`cooperative_id` dimension exposed by the metrics pipeline. Never add
`tradeId`, `buyerAddress`, or any personal identifier as a label.

| Input metric | Purpose |
|---|---|
| `amana_trades_total{event}` | Trade lifecycle counts (created, funded, delivered, released, disputed, expired) |
| `amana_trade_time_to_fund_ms` | Funding latency |
| `amana_trade_time_to_release_ms{outcome}` | Settlement speed by outcome |
| `amana_trade_gmv_usdc_cents{outcome}` | Trade volume in USDC cents |
| `amana_dispute_rate_anomalies_total{outcome}` | Dispute detection events |

### Measurable outcomes

- **Trade completion rate**: `released / created` over the reporting window.
- **Settlement outcome split**: `released` vs `refunded` counts and GMV.
- **Dispute rate**: `disputed / funded` (see recording rule above).
- **Pilot progress**: cumulative `released` count and GMV per cooperative.
- **Funding latency**: p95 of `amana_trade_time_to_fund_ms`.

### Example queries

```promql
# Trade completion rate for a cooperative over 24h
sum(increase(amana_trades_total{event="released",cooperative_id="<coop>"}[24h]))
/
sum(increase(amana_trades_total{event="created",cooperative_id="<coop>"}[24h]))

# Settlement outcome split (counts)
sum by (outcome) (increase(amana_trade_time_to_release_ms_count{cooperative_id="<coop>"}[24h]))

# Released GMV in USD
sum(increase(amana_trade_gmv_usdc_cents_sum{outcome="released",cooperative_id="<coop>"}[24h])) / 100
```

### Privacy and authorization

- Dashboard access is restricted to authenticated cooperative administrators
  and operations staff; authorization is enforced by the existing role checks.
- Only aggregate, low-cardinality metrics are exposed — no buyer/seller
  addresses, trade IDs, or personal data appear in labels or panels.
- Entity-level detail remains in structured logs with existing access controls.

### Validation scenarios

- **Successful trade**: `created → funded → delivered → released` increments
  the expected counters and GMV.
- **Expired trade**: `created → expired` increments `expired` and refund
  outcome without inflating released GMV.
- **Disputed trade**: `funded → disputed` raises the dispute rate and anomaly
  counter.
- **Regression**: cooperative scoping does not alter global metric values.

---

## Farmer Payout Time Distribution Report

> Addresses issue #750 — farmer payout time distribution report.

### Intended users

- **Cooperative administrators** — understand how long farmers wait between
  delivery confirmation and receiving settlement, and whether payouts are
  timely.
- **Operations / support staff** — identify slow or stalled payouts to
  intervene before they become disputes.
- **Programme leads** — report payout timeliness as a pilot outcome.

### Inputs

Reuses the existing settlement histogram — no new metric or label is
introduced. The report is derived from `amana_trade_time_to_release_ms`
filtered to the `released` outcome (funds released to the farmer/seller),
scoped by `cooperative_id` at query time. Payout time is measured from
`FUNDED` to `released`, consistent with the settlement terminology used
throughout this catalog.

| Input metric | Purpose |
|---|---|
| `amana_trade_time_to_release_ms{outcome="released"}` | Distribution of farmer payout latency |
| `amana_trades_total{event="released"}` | Payout count for the reporting window |
| `amana_trade_gmv_usdc_cents{outcome="released"}` | Payout volume in USDC cents |

### Measurable outcome

- **Payout time distribution**: p50 / p90 / p95 of
  `amana_trade_time_to_release_ms{outcome="released"}` per cooperative.
- **Timeliness rate**: share of released payouts completing within the
  suggested SLO (p95 < 24 hours).
- **Payout volume**: released count and GMV alongside the distribution so
  latency is read in context.

### Example queries

```promql
# Payout time percentiles for a cooperative over 24h
histogram_quantile(0.50, sum by (le) (rate(amana_trade_time_to_release_ms_bucket{outcome="released",cooperative_id="<coop>"}[24h])))
histogram_quantile(0.95, sum by (le) (rate(amana_trade_time_to_release_ms_bucket{outcome="released",cooperative_id="<coop>"}[24h])))

# Share of payouts released within 24h (86_400_000 ms)
sum(rate(amana_trade_time_to_release_ms_bucket{outcome="released",cooperative_id="<coop>",le="86400000"}[24h]))
/
sum(rate(amana_trade_time_to_release_ms_count{outcome="released",cooperative_id="<coop>"}[24h]))
```

### Privacy and authorization

- Access is restricted to authenticated cooperative administrators and
  operations staff via the existing role checks.
- Only aggregate histogram buckets are exposed — no farmer identity, wallet
  address, trade ID, or personal data appears in labels or panels.
- Per-farmer payout detail remains in structured logs under existing access
  controls.

### Validation scenarios

- **Successful payout**: `funded → delivered → released` records a sample in
  `amana_trade_time_to_release_ms{outcome="released"}` and increments the
  released count and GMV.
- **Refunded trade**: `outcome="refunded"` samples are excluded from the
  farmer payout distribution and do not inflate payout timeliness.
- **Disputed trade**: `funded → disputed` does not record a released payout
  sample until settlement resolves.
- **Regression**: filtering to `outcome="released"` leaves the combined
  settlement histogram and global metric values unchanged.

---

## Dispute Resolution Duration Report

> Addresses issue #751 — operational report on how long disputes take to
> resolve, without exposing personal data.

### Intended users

- **Operations / support leads** — triage disputes that are aging past the
  target resolution window.
- **Product & roadmap owners** — understand whether dispute handling is a
  bottleneck in the trade lifecycle.
- **On-call engineers** — correlate dispute-resolution latency with incident
  windows.

### Inputs

- `amana_trades_total{event="disputed"}` — dispute initiation events.
- `amana_trades_total{event="released"}` and
  `amana_trades_total{event="refunded"}` — terminal settlement events.
- `amana_trade_time_to_release_ms{outcome}` — settlement latency histogram,
  used as the proxy for dispute resolution duration when a dispute resolves
  into a release or refund.
- Structured logs keyed by `tradeId` (never as a metric label) for
  entity-level drill-down.

### Measurable outcome

**Dispute resolution duration** = elapsed time from the `disputed` event to
terminal settlement (`released` or `refunded`) for the same trade, reported
as a distribution (p50 / p95) over a rolling window.

**Target**: p95 dispute resolution duration < 48 hours.

### PromQL

```promql
# p95 dispute resolution duration (proxy via settlement latency)
histogram_quantile(
  0.95,
  sum by (le) (rate(amana_trade_time_to_release_ms_bucket[24h]))
)

# Dispute resolution throughput: settled disputes per hour
rate(amana_trades_total{event="released"}[1h])
+ rate(amana_trades_total{event="refunded"}[1h])
```

### Privacy & data minimization

- Report only aggregate distributions and counts — never per-trade or
  per-party identifiers.
- Do not add `tradeId`, `buyerAddress`, `sellerAddress`, or any PII as metric
  labels; keep entity-level detail in structured logs with existing access
  controls.
- No secrets, credentials, or wallet addresses appear in this report.

### Validation scenarios

| Scenario | Expected report behavior |
|---|---|
| Dispute initiated then resolved via `released` | Counted in resolution throughput; duration recorded in histogram |
| Dispute initiated then resolved via `refunded` | Counted in resolution throughput; duration recorded in histogram |
| Dispute initiated, still open | Appears in `disputed` counter but not in resolution throughput |
| No disputes in window | Report shows zero throughput; histogram quantile is empty (no NaN alert) |

### Regression coverage

Existing `amana_trades_total`, `amana_trade_time_to_release_ms`, and
`amana_trade_gmv_usdc_cents` semantics are unchanged; this report is a
read-only aggregation over those metrics.

---

## Cardinality Notes

All labels are **low-cardinality by design** — `event` has 8 fixed values,
`outcome` has 2. Never add `tradeId`, `buyerAddress`, or any per-entity
identifier as a label — those would explode the time-series cardinality and
make your Prometheus expensive to run. Keep entity-level detail in structured
logs instead.

---

## Loss-Sharing Worked Examples

> Addresses issue #549 — worked examples for loss ratios, rounding, fees, and
> partial delivery outcomes. All figures are illustrative and use integer
> USDC cents (1 USDC = 100 cents) to mirror `amana_trade_gmv_usdc_cents`.
> No real addresses, trade IDs, or PII appear in these examples.

### Conventions

- Amounts are integer **USDC cents**; `100` = 1.00 USDC.
- Fee basis points (`bps`) are applied as `amount * bps / 10_000`.
- Rounding is **half-up** on the fee, then the remainder goes to the
  counterparty so the split always sums back to the original amount.
- A **loss** is any shortfall between the escrowed amount and the amount
  actually recoverable (partial delivery, dispute split, or expiry refund).

### Example 1 — Loss ratio on a partial delivery

Escrow of **1 000.00 USDC** (`100000` cents). Seller delivers only 60% of the
agreed quantity; the buyer accepts the partial delivery.

| Step | Computation | Cents |
|---|---|---|
| Escrowed | — | `100000` |
| Delivered value (60%) | `100000 * 6000 / 10000` | `60000` |
| Loss (undelivered) | `100000 - 60000` | `40000` |
| Loss ratio | `40000 / 100000` | `0.40` (40%) |

Loss ratio is reported as a fraction of escrow, so it maps directly onto the
`amana_trade_gmv_usdc_cents` histogram (loss = escrow − released value).

### Example 2 — Fee rounding (half-up)

Platform fee of **250 bps (2.5%)** on a released amount of `33333` cents.

| Step | Computation | Cents |
|---|---|---|
| Raw fee | `33333 * 250 / 10000` = `833.325` | — |
| Rounded fee (half-up) | `round(833.325)` | `833` |
| Seller payout | `33333 - 833` | `32500` |

Edge case: when the raw fee lands exactly on `.5` (e.g. `amount = 200`,
`bps = 250` → `5.0`), half-up rounds **up** to `5`. The seller payout is
`amount - fee`, so the split always reconciles to the escrowed total — never
emit a fee that exceeds the amount.

### Example 3 — Dispute split with fees

Escrow `50000` cents, dispute resolved **70% buyer / 30% seller**. A 250 bps
fee applies only to the seller's released portion.

| Step | Computation | Cents |
|---|---|---|
| Buyer refund (70%) | `50000 * 7000 / 10000` | `35000` |
| Seller gross (30%) | `50000 - 35000` | `15000` |
| Fee on seller gross | `round(15000 * 250 / 10000)` = `round(375)` | `375` |
| Seller net | `15000 - 375` | `14625` |
| Total out | `35000 + 14625 + 375` | `50000` ✓ |

### Example 4 — Expiry refund (full loss to seller)

Escrow `80000` cents expires before delivery. Buyer is refunded in full; the
seller receives nothing and no fee is charged.

| Step | Computation | Cents |
|---|---|---|
| Buyer refund | `80000` | `80000` |
| Seller payout | — | `0` |
| Fee | — | `0` |
| Loss ratio (seller) | `80000 / 80000` | `1.00` (100%) |

This is recorded under `amana_trade_time_to_release_ms{outcome="refunded"}`
and `amana_trades_total{event="expired"}`.

### Failure states to handle

- **Zero / negative amount** — reject before any fee math; never divide by a
  zero escrow when computing loss ratio.
- **`bps` out of range** — clamp or reject `bps > 10000` so the fee can never
  exceed the amount.
- **Rounding drift** — always derive the counterparty share as
  `amount - fee` (not an independent rounded value) so the split sums exactly.
- **Partial delivery below threshold** — if delivered value is `0`, treat as a
  full loss and route to the expiry/dispute path rather than releasing funds.

---

## Verifying metrics in staging

1. Start the backend with `PROMETHEUS_PORT=9464`.
2. `curl http://localhost:9464/metrics | grep amana_trades`
3. Create, fund, and release a trade through the API.
4. Re-curl; counters should have incremented as expected.

For the time-based histograms, look for `amana_trade_time_to_fund_ms_bucket`
and `amana_trade_time_to_release_ms_bucket` lines.

---

## Implementation files

| File | Role |
|---|---|
| `src/lib/metrics.ts` | Metric definitions and `record*` functions |
| `src/services/eventHandlers.ts` | Wires funnel counters + GMV to on-chain events |
| `src/services/trade.service.ts` | Wires `created` counter to DB-side creation |
| `src/services/tradeExpiry.service.ts` | Wires `expired` counter to the sweeper |

