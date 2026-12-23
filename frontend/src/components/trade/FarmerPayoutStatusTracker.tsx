"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";

export type PayoutStatus = "PENDING" | "PROCESSING" | "SETTLED" | "FAILED";

export interface PayoutMilestone {
  id: string;
  index: number;
  label: string;
  amount: string;
  status: PayoutStatus;
  settledAt?: string | null;
  txHash?: string | null;
}

export interface PayoutTrackerResponse {
  tradeId: string;
  currency: string;
  totalAmount: string;
  milestones: PayoutMilestone[];
}

type LoadState = "loading" | "empty" | "success" | "error";

const STATUS_LABEL: Record<PayoutStatus, string> = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  SETTLED: "Settled",
  FAILED: "Failed",
};

const STATUS_STYLE: Record<PayoutStatus, string> = {
  PENDING: "bg-surface-secondary text-text-secondary",
  PROCESSING: "bg-gold/10 text-gold",
  SETTLED: "bg-green-500/10 text-green-500",
  FAILED: "bg-red-500/10 text-red-500",
};

function formatAmount(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${amount} ${currency}`;
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 7 })} ${currency}`;
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export interface FarmerPayoutStatusTrackerProps {
  tradeId: string;
  /** Optional pre-fetched payload; when omitted the tracker loads it itself. */
  initialData?: PayoutTrackerResponse | null;
}

export function FarmerPayoutStatusTracker({
  tradeId,
  initialData,
}: FarmerPayoutStatusTrackerProps) {
  const [data, setData] = useState<PayoutTrackerResponse | null>(initialData ?? null);
  const [state, setState] = useState<LoadState>(initialData ? "success" : "loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tradeId) {
      setState("error");
      setErrorMessage("A trade id is required to load payout status.");
      return;
    }
    setState("loading");
    setErrorMessage(null);
    try {
      const response = await api.get<PayoutTrackerResponse>(
        `/trades/${encodeURIComponent(tradeId)}/payouts`
      );
      setData(response);
      setState(response?.milestones?.length ? "success" : "empty");
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setErrorMessage("You are not authorized to view payout status for this trade.");
      } else if (error instanceof ApiError && error.status === 404) {
        setData(null);
        setState("empty");
        return;
      } else {
        setErrorMessage(
          error instanceof Error ? error.message : "Unable to load payout status."
        );
      }
      setState("error");
    }
  }, [tradeId]);

  useEffect(() => {
    if (initialData) return;
    void load();
  }, [initialData, load]);

  const milestones = useMemo(
    () => [...(data?.milestones ?? [])].sort((a, b) => a.index - b.index),
    [data]
  );

  const settledTotal = useMemo(
    () =>
      milestones
        .filter((m) => m.status === "SETTLED")
        .reduce((sum, m) => sum + (Number(m.amount) || 0), 0),
    [milestones]
  );

  if (state === "loading") {
    return (
      <section
        aria-busy="true"
        aria-live="polite"
        className="rounded-xl border border-border bg-surface p-6"
      >
        <h2 className="text-lg font-semibold text-text-primary mb-4">
          Payout Status
        </h2>
        <div className="space-y-3" role="status">
          <span className="sr-only">Loading payout status…</span>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-14 rounded-lg bg-surface-secondary animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (state === "error") {
    return (
      <section
        role="alert"
        className="rounded-xl border border-red-500/30 bg-surface p-6"
      >
        <h2 className="text-lg font-semibold text-text-primary mb-2">
          Payout Status
        </h2>
        <p className="text-text-secondary mb-4">
          {errorMessage ?? "Unable to load payout status."}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="px-4 py-2 bg-gold text-text-inverse rounded-lg font-medium hover:bg-gold-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          Try Again
        </button>
      </section>
    );
  }

  if (state === "empty") {
    return (
      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold text-text-primary mb-2">
          Payout Status
        </h2>
        <p className="text-text-secondary">
          No payout milestones have been scheduled for this trade yet.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between mb-4">
        <h2 className="text-lg font-semibold text-text-primary">Payout Status</h2>
        <p className="text-sm text-text-secondary">
          {formatAmount(String(settledTotal), data?.currency ?? "")} settled of{" "}
          {formatAmount(data?.totalAmount ?? "0", data?.currency ?? "")}
        </p>
      </header>

      <ol className="space-y-3">
        {milestones.map((milestone) => (
          <li
            key={milestone.id}
            className="flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium text-text-primary truncate">
                {milestone.label}
              </p>
              <p className="text-sm text-text-secondary">
                {formatAmount(milestone.amount, data?.currency ?? "")}
                {milestone.settledAt
                  ? ` · Settled ${formatDate(milestone.settledAt)}`
                  : ""}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[milestone.status]}`}
            >
              {STATUS_LABEL[milestone.status]}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default FarmerPayoutStatusTracker;
