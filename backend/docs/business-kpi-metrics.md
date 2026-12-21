# Business KPI Metrics Catalog

> Addresses issue #232 — product funnel analytics instrumentation.
> Addresses issue #749 — cooperative-level activity dashboard.
> Addresses issue #750 — farmer payout time distribution report.

## Overview

The backend exposes two classes of metrics via the OTel → Prometheus pipeline
(scraped on `PROMETHEUS_PORT`, default **9464**):

1. **Infrastructure / Stellar metrics** — already defined in `lib/metrics.ts`
   (Stellar RPC call latency, transaction outcomes, reconciliation drift, etc.)
2. **Product-funnel / KPI metrics** (this document) — cardinality-safe counters
   and histograms covering the escrow trade lifecycle so leadership, on-call,
   and roadmap decisions have quantitative product health visibility.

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
- A **loss** is any shortfall between the escrowed amount and the am
