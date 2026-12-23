/**
 * Cooperative settlement history helpers (issue #646).
 *
 * Pure, framework-free domain rules for the cooperative settlement history
 * dashboard: normalising trade records into settlement rows, filtering by
 * status/date range, and aggregating cooperative-level totals.
 */

export type SettlementStatus =
  | "completed"
  | "pending"
  | "disputed"
  | "cancelled";

export interface SettlementTradeLike {
  tradeId: string;
  buyerAddress: string;
  sellerAddress: string;
  amountUsdc: string | number;
  status: string;
  createdAt?: string | Date | null;
  completedAt?: string | Date | null;
}

export interface SettlementRow {
  tradeId: string;
  counterparty: string;
  amountUsdc: number;
  status: SettlementStatus;
  settledAt: string | null;
}

export interface SettlementSummary {
  totalSettledUsdc: number;
  completedCount: number;
  pendingCount: number;
  disputedCount: number;
  cancelledCount: number;
}

export interface SettlementFilter {
  status: SettlementStatus | "all";
  from?: string | null;
  to?: string | null;
}

const STATUS_MAP: Record<string, SettlementStatus> = {
  COMPLETED: "completed",
  FUNDED: "pending",
  DELIVERED: "pending",
  CREATED: "pending",
  PENDING_SIGNATURE: "pending",
  DISPUTED: "disputed",
  CANCELLED: "cancelled",
  EXPIRED: "cancelled",
};

export function normalizeSettlementStatus(status: string): SettlementStatus {
  return STATUS_MAP[String(status ?? "").toUpperCase()] ?? "pending";
}

export function toSettlementRow(
  trade: SettlementTradeLike,
  viewerAddress?: string | null,
): SettlementRow {
  const viewer = (viewerAddress ?? "").toLowerCase();
  const buyer = (trade.buyerAddress ?? "").toLowerCase();
  const seller = (trade.sellerAddress ?? "").toLowerCase();
  const counterparty = viewer && viewer === buyer ? seller : buyer;
  const amount = Number(trade.amountUsdc);

  return {
    tradeId: trade.tradeId,
    counterparty,
    amountUsdc: Number.isFinite(amount) ? amount : 0,
    status: normalizeSettlementStatus(trade.status),
    settledAt: toIsoString(trade.completedAt ?? trade.createdAt ?? null),
  };
}

function toIsoString(value: string | Date | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function filterSettlementRows(
  rows: SettlementRow[],
  filter: SettlementFilter,
): SettlementRow[] {
  const from = filter.from ? new Date(filter.from).getTime() : null;
  const to = filter.to ? new Date(filter.to).getTime() : null;

  return rows.filter((row) => {
    if (filter.status !== "all" && row.status !== filter.status) return false;
    if (from !== null || to !== null) {
      if (!row.settledAt) return false;
      const ts = new Date(row.settledAt).getTime();
      if (from !== null && ts < from) return false;
      if (to !== null && ts > to) return false;
    }
    return true;
  });
}

export function summarizeSettlements(rows: SettlementRow[]): SettlementSummary {
  return rows.reduce<SettlementSummary>(
    (acc, row) => {
      if (row.status === "completed") {
        acc.completedCount += 1;
        acc.totalSettledUsdc += row.amountUsdc;
      } else if (row.status === "pending") {
        acc.pendingCount += 1;
      } else if (row.status === "disputed") {
        acc.disputedCount += 1;
      } else {
        acc.cancelledCount += 1;
      }
      return acc;
    },
    {
      totalSettledUsdc: 0,
      completedCount: 0,
      pendingCount: 0,
      disputedCount: 0,
      cancelledCount: 0,
    },
  );
}

export function formatUsdc(amount: number): string {
  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USDC`;
}
