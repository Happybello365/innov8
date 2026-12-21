// src/types/trade.ts

/**
 * Canonical trade lifecycle statuses.
 *
 * These values are shared with the backend API and the mobile client so that
 * every platform reports the same status for a trade. Do not add ad-hoc
 * statuses here; extend the canonical enum in one place instead.
 */
export const TRADE_STATUSES = [
  "DRAFT",
  "PENDING",
  "IN TRANSIT",
  "SETTLED",
  "DISPUTED",
] as const;

export type TradeStatus = (typeof TRADE_STATUSES)[number];

/**
 * Plain-language labels shown to farmers, buyers, and cooperative
 * coordinators. Keep these free of technical or blockchain jargon.
 */
export const TRADE_STATUS_LABELS: Record<TradeStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Awaiting funding",
  "IN TRANSIT": "In transit",
  SETTLED: "Settled",
  DISPUTED: "In dispute",
};

export function isTradeStatus(value: unknown): value is TradeStatus {
  return (
    typeof value === "string" &&
    (TRADE_STATUSES as readonly string[]).includes(value)
  );
}

export function getTradeStatusLabel(status: TradeStatus): string {
  return TRADE_STATUS_LABELS[status] ?? status;
}

export interface TradeParty {
  name: string;
  walletAddress: string;
  trustScore: number;
  avatar?: string;
}

export interface TimelineEvent {
  id: string;
  type: "escrow_funded" | "inspection_passed" | "dispatched" | "settlement";
  title: string;
  description?: string;
  timestamp?: string;
  status: "completed" | "current" | "pending";
  tracking?: {
    trackingNumber: string;
    imageUrl?: string;
  };
}

export type TransactionEventStatus = "completed" | "active" | "pending";

export type TransactionEventActor = "system" | "buyer" | "seller" | "driver";

export interface TransactionEvent {
  id: string;
  title: string;
  actor: TransactionEventActor;
  status?: TransactionEventStatus;
  timestamp?: string;
  description?: string;
}

export interface LossRatio {
  label: string;
  value: number; // percentage 0-100
}

export interface TradeNote {
  id: string;
  tradeId: string;
  authorAddress: string;
  authorName?: string;
  body: string;
  createdAt: string;
}

export interface TradeDetail {
  id: string;
  commodity: string;
  quantity: string; // e.g. "20 Tons Non-GMO"
  category: string; // e.g. "Grains / Legumes"
  status: TradeStatus;
  initiatedAt: string;

  buyer: TradeParty;
  seller: TradeParty;

  // Financials (plain-language terms)
  /** Amount held in escrow until the trade settles. */
  vaultAmountLocked: number;
  /** Agreed value of the goods being traded. */
  assetValue: number;
  /** Platform service fee, expressed as a percentage of the asset value. */
  platformFeePercent: number;
  /** Platform service fee in the settlement currency. */
  platformFee: number;
  /** Estimated network transaction cost, shown as a display string. */
  networkGasEst: string;

  // Contract
  contractId: string;
  incoterms: string;
  originPort: string;
  destinationPort: string;
  eta: string;
  etaLabel?: string;
  carrier: string;

  // Timeline
  timeline: TimelineEvent[];

  // Chronological transaction timeline
  transactionTimeline?: TransactionEvent[];
  currentTransactionIndex?: number;

  // Optional loss ratios
  lossRatios?: LossRatio[];
}
