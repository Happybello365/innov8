/**
 * Settlement funnel metric catalog (versioned).
 *
 * Defines the operational measures used to understand trade completion,
 * settlement outcomes, and pilot progress without exposing personal data.
 *
 * Terminology (consistent across the catalog):
 *   created          - trade record exists (lifecycle start)
 *   funded/escrowed  - buyer funds are held in escrow
 *   delivered        - seller marked the trade delivered
 *   release requested- buyer requested escrow release
 *   settled/completed- funds released to seller; trade is complete
 *   disputed         - a dispute was opened on the trade
 *   refunded         - funds returned to buyer
 *   expired/cancelled- trade ended without settlement (timeout or cancellation)
 *
 * Privacy: helpers operate only on lifecycle statuses, event types, and
 * timestamps. They never read or emit secrets, credentials, or PII
 * (names, emails, addresses, payment instrument details).
 */

export const SETTLEMENT_FUNNEL_CATALOG_VERSION = '1.0.0';

/** Canonical trade lifecycle statuses used by the funnel. */
export type TradeLifecycleStatus =
  | 'created'
  | 'funded'
  | 'delivered'
  | 'release_requested'
  | 'settled'
  | 'disputed'
  | 'refunded'
  | 'expired'
  | 'cancelled';

/** Canonical lifecycle event types emitted by the trade workflow. */
export type TradeLifecycleEventType =
  | 'trade.created'
  | 'trade.funded'
  | 'trade.delivered'
  | 'trade.release_requested'
  | 'trade.settled'
  | 'trade.disputed'
  | 'trade.refunded'
  | 'trade.expired'
  | 'trade.cancelled';

/** Minimal, PII-free view of a trade lifecycle event. */
export interface TradeLifecycleEvent {
  tradeId: string;
  type: TradeLifecycleEventType;
  occurredAt: Date | string;
}

/** Minimal, PII-free view of a trade record. */
export interface TradeLifecycleRecord {
  tradeId: string;
  status: TradeLifecycleStatus;
  createdAt: Date | string;
  fundedAt?: Date | string | null;
  deliveredAt?: Date | string | null;
  releaseRequestedAt?: Date | string | null;
  settledAt?: Date | string | null;
  disputedAt?: Date | string | null;
  refundedAt?: Date | string | null;
  expiredAt?: Date | string | null;
  cancelledAt?: Date | string | null;
}

/** Minimal, PII-free view of a reconciliation entry. */
export interface ReconciliationEntry {
  tradeId: string;
  outcome: 'settled' | 'refunded' | 'expired' | 'cancelled' | 'open';
  amountMinor: number;
  currency: string;
  recordedAt: Date | string;
}

export type MetricId =
  | 'trades_created'
  | 'trades_funded'
  | 'trades_delivered'
  | 'trades_release_requested'
  | 'trades_settled'
  | 'trades_disputed'
  | 'trades_refunded'
  | 'trades_expired_or_cancelled'
  | 'funding_conversion_rate'
  | 'delivery_conversion_rate'
  | 'settlement_conversion_rate'
  | 'dispute_rate'
  | 'refund_rate'
  | 'median_time_to_settlement_hours'
  | 'reconciliation_settled_amount_minor';

export interface MetricDefinition {
  id: MetricId;
  name: string;
  description: string;
  intendedUsers: string[];
  inputs: string[];
  formula: string;
  measurableOutcome: string;
  unit: 'count' | 'ratio' | 'hours' | 'minor_currency_amount';
}

/**
 * Versioned catalog of settlement funnel metric definitions.
 * Consumers should key dashboards/reports on `id` and record
 * `SETTLEMENT_FUNNEL_CATALOG_VERSION` alongside snapshots.
 */
export const SETTLEMENT_FUNNEL_METRICS: readonly MetricDefinition[] = [
  {
    id: 'trades_created',
    name: 'Trades created',
    description: 'Number of trades whose lifecycle started in the period.',
    intendedUsers: ['Operations', 'Product', 'Pilot leads'],
    inputs: ['trade.created events', 'trade createdAt timestamps'],
    formula: 'count(distinct tradeId where status reached created)',
    measurableOutcome: 'Volume of new trade demand entering the funnel.',
    unit: 'count',
  },
  {
    id: 'trades_funded',
    name: 'Trades funded (escrowed)',
    description: 'Number of trades that reached the funded/escrowed stage.',
    intendedUsers: ['Operations', 'Finance', 'Product'],
    inputs: ['trade.funded events', 'trade fundedAt timestamps'],
    formula: 'count(distinct tradeId where status reached funded)',
    measurableOutcome: 'Buyer commitment and escrow inflow.',
    unit: 'count',
  },
  {
    id: 'trades_delivered',
    name: 'Trades delivered',
    description: 'Number of funded trades marked delivered by the seller.',
    intendedUsers: ['Operations', 'Product'],
    inputs: ['trade.delivered events', 'trade deliveredAt timestamps'],
    formula: 'count(distinct tradeId where status reached delivered)',
    measurableOutcome: 'Fulfilment progress after funding.',
    unit: 'count',
  },
  {
    id: 'trades_release_requested',
    name: 'Release requested',
    description: 'Number of delivered trades where the buyer requested escrow release.',
    intendedUsers: ['Operations', 'Product'],
    inputs: ['trade.release_requested events', 'trade releaseRequestedAt timestamps'],
    formula: 'count(distinct tradeId where status reached release_requested)',
    measurableOutcome: 'Buyer acceptance signal before settlement.',
    unit: 'count',
  },
  {
    id: 'trades_settled',
    name: 'Trades settled (completed)',
    description: 'Number of trades whose escrow was released and lifecycle completed.',
    intendedUsers: ['Operations', 'Finance', 'Pilot leads'],
    inputs: ['trade.settled events', 'trade settledAt timestamps'],
    formula: 'count(distinct tradeId where status reached settled)',
    measurableOutcome: 'Completed trade volume and pilot success.',
    unit: 'count',
  },
  {
    id: 'trades_disputed',
    name: 'Trades disputed',
    description: 'Number of trades with a dispute opened at any point.',
    intendedUsers: ['Operations', 'Support', 'Risk'],
    inputs: ['trade.disputed events', 'trade disputedAt timestamps'],
    formula: 'count(distinct tradeId where status reached disputed)',
    measurableOutcome: 'Dispute load requiring operational intervention.',
    unit: 'count',
  },
  {
    id: 'trades_refunded',
    name: 'Trades refunded',
    description: 'Number of trades where escrowed funds were returned to the buyer.',
    intendedUsers: ['Operations', 'Finance', 'Risk'],
    inputs: ['trade.refunded events', 'trade refundedAt timestamps'],
    formula: 'count(distinct tradeId where status reached refunded)',
    measurableOutcome: 'Failed settlement outcomes returned to buyers.',
    unit: 'count',
  },
  {
    id: 'trades_expired_or_cancelled',
    name: 'Trades expired or cancelled',
    description: 'Number of trades that ended without settlement via expiry or cancellation.',
    intendedUsers: ['Operations', 'Product'],
    inputs: ['trade.expired events', 'trade.cancelled events', 'expiredAt/cancelledAt timestamps'],
    formula: 'count(distinct tradeId where status reached expired or cancelled)',
    measurableOutcome: 'Drop-off before settlement due to timeout or cancellation.',
    unit: 'count',
  },
  {
    id: 'funding_conversion_rate',
    name: 'Funding conversion rate',
    description: 'Share of created trades that reached the funded/escrowed stage.',
    intendedUsers: ['Product', 'Operations', 'Pilot leads'],
    inputs: ['trades_created', 'trades_funded'],
    formula: 'trades_funded / trades_created',
    measurableOutcome: 'Effectiveness of the created-to-funded step.',
    unit: 'ratio',
  },
  {
    id: 'delivery_conversion_rate',
    name: 'Delivery conversion rate',
    description: 'Share of funded trades that reached the delivered stage.',
    intendedUsers: ['Operations', 'Product'],
    inputs: ['trades_funded', 'trades_delivered'],
    formula: 'trades_delivered / trades_funded',
    measurableOutcome: 'Effectiveness of seller fulfilment after funding.',
    unit: 'ratio',
  },
  {
    id: 'settlement_conversion_rate',
    name: 'Settlement conversion rate',
    description: 'Share of created trades that reached settled/completed.',
    intendedUsers: ['Product', 'Operations', 'Pilot leads'],
    inputs: ['trades_created', 'trades_settled'],
    formula: 'trades_settled / trades_created',
    measurableOutcome: 'End-to-end trade completion rate.',
    unit: 'ratio',
  },
  {
    id: 'dispute_rate',
    name: 'Dispute rate',
    description: 'Share of funded trades that were disputed.',
    intendedUsers: ['Risk', 'Operations', 'Support'],
    inputs: ['trades_funded', 'trades_disputed'],
    formula: 'trades_disputed / trades_funded',
    measurableOutcome: 'Quality and trust signal across the settlement funnel.',
    unit: 'ratio',
  },
  {
    id: 'refund_rate',
    name: 'Refund rate',
    description: 'Share of funded trades that were refunded.',
    intendedUsers: ['Risk', 'Finance', 'Operations'],
    inputs: ['trades_funded', 'trades_refunded'],
    formula: 'trades_refunded / trades_funded',
    measurableOutcome: 'Rate of failed settlement outcomes.',
    unit: 'ratio',
  },
  {
    id: 'median_time_to_settlement_hours',
    name: 'Median time to settlement (hours)',
    description: 'Median elapsed hours between trade creation and settlement.',
    intendedUsers: ['Operations', 'Product', 'Pilot leads'],
    inputs: ['trade createdAt timestamps', 'trade settledAt timestamps'],
    formula: 'median(settledAt - createdAt) in hours over settled trades',
    measurableOutcome: 'Speed of trade completion for pilot participants.',
    unit: 'hours',
  },
  {
    id: 'reconciliation_settled_amount_minor',
    name: 'Reconciled settled amount (minor units)',
    description: 'Total settled amount in minor currency units from reconciliation entries.',
    intendedUsers: ['Finance', 'Operations'],
    inputs: ['reconciliation entries with outcome=settled', 'amountMinor', 'currency'],
    formula: 'sum(amountMinor where outcome = settled), grouped by currency',
    measurableOutcome: 'Financial reconciliation of settled trade value.',
    unit: 'minor_currency_amount',
  },
] as const;

/** Look up a metric definition by id. */
export function getMetricDefinition(id: MetricId): MetricDefinition | undefined {
  return SETTLEMENT_FUNNEL_METRICS.find((metric) => metric.id === id);
}

/** Return the catalog keyed by metric id. */
export function getMetricCatalogById(): Record<MetricId, MetricDefinition> {
  const catalog = {} as Record<MetricId, MetricDefinition>;
  for (const metric of SETTLEMENT_FUNNEL_METRICS) {
    catalog[metric.id] = metric;
  }
  return catalog;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function isValidDate(value: Date | string | null | undefined): value is Date | string {
  if (value === null || value === undefined) return false;
  const date = toDate(value);
  return !Number.isNaN(date.getTime());
}

function reachedStatus(trade: TradeLifecycleRecord, status: TradeLifecycleStatus): boolean {
  switch (status) {
    case 'created':
      return isValidDate(trade.createdAt);
    case 'funded':
      return isValidDate(trade.fundedAt);
    case 'delivered':
      return isValidDate(trade.deliveredAt);
    case 'release_requested':
      return isValidDate(trade.releaseRequestedAt);
    case 'settled':
      return isValidDate(trade.settledAt);
    case 'disputed':
      return isValidDate(trade.disputedAt);
    case 'refunded':
      return isValidDate(trade.refundedAt);
    case 'expired':
      return isValidDate(trade.expiredAt);
    case 'cancelled':
      return isValidDate(trade.cancelledAt);
    default:
      return false;
  }
}

function eventReachedStatus(event: TradeLifecycleEvent, status: TradeLifecycleStatus): boolean {
  const mapping: Record<TradeLifecycleStatus, TradeLifecycleEventType> = {
    created: 'trade.created',
    funded: 'trade.funded',
    delivered: 'trade.delivered',
    release_requested: 'trade.release_requested',
    settled: 'trade.settled',
    disputed: 'trade.disputed',
    refunded: 'trade.refunded',
    expired: 'trade.expired',
    cancelled: 'trade.cancelled',
  };
  return event.type === mapping[status];
}

export interface SettlementFunnelCounts {
  tradesCreated: number;
  tradesFunded: number;
  tradesDelivered: number;
  tradesReleaseRequested: number;
  tradesSettled: number;
  tradesDisputed: number;
  tradesRefunded: number;
  tradesExpiredOrCancelled: number;
}

export interface SettlementFunnelRates {
  fundingConversionRate: number | null;
  deliveryConversionRate: number | null;
  settlementConversionRate: number | null;
  disputeRate: number | null;
  refundRate: number | null;
}

export interface SettlementFunnelSnapshot {
  catalogVersion: string;
  counts: SettlementFunnelCounts;
  rates: SettlementFunnelRates;
  medianTimeToSettlementHours: number | null;
}

function safeRatio(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Compute funnel counts from trade lifecycle records.
 * Records are deduplicated by tradeId; a trade counts toward a stage if its
 * corresponding timestamp is present.
 */
export function computeFunnelCountsFromTrades(
  trades: readonly TradeLifecycleRecord[],
): SettlementFunnelCounts {
  const seen = new Set<string>();
  const counts: SettlementFunnelCounts = {
    tradesCreated: 0,
    tradesFunded: 0,
    tradesDelivered: 0,
    tradesReleaseRequested: 0,
    tradesSettled: 0,
    tradesDisputed: 0,
    tradesRefunded: 0,
    tradesExpiredOrCancelled: 0,
  };

  for (const trade of trades) {
    if (seen.has(trade.tradeId)) continue;
    seen.add(trade.tradeId);

    if (reachedStatus(trade, 'created')) counts.tradesCreated += 1;
    if (reachedStatus(trade, 'funded')) counts.tradesFunded += 1;
    if (reachedStatus(trade, 'delivered')) counts.tradesDelivered += 1;
    if (reachedStatus(trade, 'release_requested')) counts.tradesReleaseRequested += 1;
    if (reachedStatus(trade, 'settled')) counts.tradesSettled += 1;
    if (reachedStatus(trade, 'disputed')) counts.tradesDisputed += 1;
    if (reachedStatus(trade, 'refunded')) counts.tradesRefunded += 1;
    if (reachedStatus(trade, 'expired') || reachedStatus(trade, 'cancelled')) {
      counts.tradesExpiredOrCancelled += 1;
    }
  }

  return counts;
}

/**
 * Compute funnel counts from lifecycle events.
 * Events are deduplicated by (tradeId, type) so replays do not double count.
 */
export function computeFunnelCountsFromEvents(
  events: readonly TradeLifecycleEvent[],
): SettlementFunnelCounts {
  const seen = new Set<string>();
  const counts: SettlementFunnelCounts = {
    tradesCreated: 0,
    tradesFunded: 0,
    tradesDelivered: 0,
    tradesReleaseRequested: 0,
    tradesSettled: 0,
    tradesDisputed: 0,
    tradesRefunded: 0,
    tradesExpiredOrCancelled: 0,
  };

  for (const event of events) {
    const key = `${event.tradeId}:${event.type}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (eventReachedStatus(event, 'created')) counts.tradesCreated += 1;
    if (eventReachedStatus(event, 'funded')) counts.tradesFunded += 1;
    if (eventReachedStatus(event, 'delivered')) counts.tradesDelivered += 1;
    if (eventReachedStatus(event, 'release_requested')) counts.tradesReleaseRequested += 1;
    if (eventReachedStatus(event, 'settled')) counts.tradesSettled += 1;
    if (eventReachedStatus(event, 'disputed')) counts.tradesDisputed += 1;
    if (eventReachedStatus(event, 'refunded')) counts.tradesRefunded += 1;
    if (eventReachedStatus(event, 'expired') || eventReachedStatus(event, 'cancelled')) {
      counts.tradesExpiredOrCancelled += 1;
    }
  }

  return counts;
}

/** Compute conversion and outcome rates from funnel counts. */
export function computeFunnelRates(counts: SettlementFunnelCounts): SettlementFunnelRates {
  return {
    fundingConversionRate: safeRatio(counts.tradesFunded, counts.tradesCreated),
    deliveryConversionRate: safeRatio(counts.tradesDelivered, counts.tradesFunded),
    settlementConversionRate: safeRatio(counts.tradesSettled, counts.tradesCreated),
    disputeRate: safeRatio(counts.tradesDisputed, counts.tradesFunded),
    refundRate: safeRatio(counts.tradesRefunded, counts.tradesFunded),
  };
}

/** Compute median hours from creation to settlement over settled trades. */
export function computeMedianTimeToSettlementHours(
  trades: readonly TradeLifecycleRecord[],
): number | null {
  const durations: number[] = [];
  const seen = new Set<string>();

  for (const trade of trades) {
    if (seen.has(trade.tradeId)) continue;
    seen.add(trade.tradeId);

    if (!isValidDate(trade.createdAt) || !isValidDate(trade.settledAt)) continue;
    const created = toDate(trade.createdAt).getTime();
    const settled = toDate(trade.settledAt).getTime();
    if (settled < created) continue;
    durations.push((settled - created) / (1000 * 60 * 60));
  }

  return median(durations);
}

/** Sum reconciled settled amounts grouped by currency (minor units). */
export function computeReconciledSettledAmountsByCurrency(
  entries: readonly ReconciliationEntry[],
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const entry of entries) {
    if (entry.outcome !== 'settled') continue;
    if (!Number.isFinite(entry.amountMinor)) continue;
    totals[entry.currency] = (totals[entry.currency] ?? 0) + entry.amountMinor;
  }
  return totals;
}

/** Build a complete funnel snapshot from trade records. */
export function buildSettlementFunnelSnapshot(
  trades: readonly TradeLifecycleRecord[],
): SettlementFunnelSnapshot {
  const counts = computeFunnelCountsFromTrades(trades);
  return {
    catalogVersion: SETTLEMENT_FUNNEL_CATALOG_VERSION,
    counts,
    rates: computeFunnelRates(counts),
    medianTimeToSettlementHours: computeMedianTimeToSettlementHours(trades),
  };
}