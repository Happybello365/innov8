export type TradeStatus =
  | 'PENDING'
  | 'FUNDED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'DISPUTED'
  | 'COMPLETED'
  | 'REFUNDED';

/**
 * Canonical trade status values shared with the backend and frontend.
 *
 * Keep this list in sync with the backend trade status enum and the web
 * frontend status union. Parity is enforced by the cross-platform trade
 * status parity tests.
 */
export const TRADE_STATUSES: readonly TradeStatus[] = [
  'PENDING',
  'FUNDED',
  'IN_TRANSIT',
  'DELIVERED',
  'DISPUTED',
  'COMPLETED',
  'REFUNDED',
] as const;

/**
 * Plain-language labels for each trade status, used in user-facing mobile
 * screens and settlement messaging. Terminology is intentionally consistent
 * with the backend and web frontend ("trade", "settlement", "buyer", "seller").
 */
export const TRADE_STATUS_LABELS: Record<TradeStatus, string> = {
  PENDING: 'Awaiting funding',
  FUNDED: 'Funds held in escrow',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered — awaiting confirmation',
  DISPUTED: 'Disputed — under review',
  COMPLETED: 'Settlement complete',
  REFUNDED: 'Refunded to buyer',
};

/**
 * Plain-language descriptions for each trade status, explaining what the
 * status means for the trade and its settlement.
 */
export const TRADE_STATUS_DESCRIPTIONS: Record<TradeStatus, string> = {
  PENDING: 'The trade has been created and is waiting for the buyer to fund escrow.',
  FUNDED: 'The buyer has funded escrow and the seller can begin delivery.',
  IN_TRANSIT: 'The seller has shipped the goods and delivery is in progress.',
  DELIVERED: 'The goods have been delivered and the buyer can confirm receipt.',
  DISPUTED: 'A party has raised a dispute and the trade is under review.',
  COMPLETED: 'The buyer confirmed receipt and funds have been released to the seller.',
  REFUNDED: 'The trade was cancelled or disputed and funds have been returned to the buyer.',
};

/**
 * Returns true when the given value is a canonical trade status.
 */
export function isTradeStatus(value: unknown): value is TradeStatus {
  return typeof value === 'string' && (TRADE_STATUSES as readonly string[]).includes(value);
}

/**
 * Returns the plain-language label for a trade status, falling back to the
 * raw status value when an unknown status is encountered.
 */
export function getTradeStatusLabel(status: TradeStatus | string): string {
  return isTradeStatus(status) ? TRADE_STATUS_LABELS[status] : String(status);
}

/**
 * Returns the plain-language description for a trade status, falling back to
 * an empty string when an unknown status is encountered.
 */
export function getTradeStatusDescription(status: TradeStatus | string): string {
  return isTradeStatus(status) ? TRADE_STATUS_DESCRIPTIONS[status] : '';
}

export interface Trade {
  id: number;
  tradeId: string;
  buyerAddress: string;
  sellerAddress: string;
  amountUsdc: string;
  status: TradeStatus;
  createdAt?: string;
  updatedAt?: string;
  buyerLossBps?: number;
  sellerLossBps?: number;
  commodity?: string;
  quantity?: string;
  unit?: string;
}

export interface TradeListResult {
  trades: Trade[];
  total: number;
  page: number;
  limit: number;
}

export interface TradeNote {
  id: string;
  tradeId: string;
  authorAddress: string;
  content: string;
  createdAt: string;
}

export interface TradeNotesResult {
  notes: TradeNote[];
}