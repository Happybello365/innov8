"use client";

/**
 * SettlementSplitPreview (#639)
 *
 * Shows how a settlement total is split among farmers (sellers), buyers and
 * financiers before funds are released.
 *
 * States: loading, empty, success, failure. Validation errors are surfaced
 * inline and announced via `role="alert"`; the whole panel is keyboard
 * reachable and responsive (stacks on small screens).
 *
 * Allocation uses the same largest-remainder rule as the backend
 * (`backend/src/lib/lossAllocation.ts`) so previewed amounts sum exactly to
 * the settlement total with zero dust.
 */

import React from "react";

export interface SettlementParty {
  /** Stable identifier for the party. */
  id: string;
  /** Display name (never an address or PII). */
  label: string;
  /** Role in the settlement. */
  role: "farmer" | "buyer" | "financier";
  /** Share of the settlement in basis points (must total 10 000). */
  shareBps: number;
}

export interface SettlementSplitPreviewProps {
  /** Total settlement amount in minor units (e.g. stroops / kobo). */
  total?: number;
  /** Parties participating in the split. */
  parties?: SettlementParty[];
  /** Currency / unit label. Defaults to "cNGN". */
  amountUnit?: string;
  /** Loading state — request in flight. */
  loading?: boolean;
  /** Failure message — request failed or user is not authorized. */
  error?: string | null;
  /** Retry handler for the failure state. */
  onRetry?: () => void;
}

const BPS_DIVISOR = 10_000;

const ROLE_LABEL: Record<SettlementParty["role"], string> = {
  farmer: "Farmer",
  buyer: "Buyer",
  financier: "Financier",
};

const ROLE_CLASS: Record<SettlementParty["role"], string> = {
  farmer: "bg-accent-emerald",
  buyer: "bg-gold",
  financier: "bg-accent-blue",
};

export interface SplitAllocation {
  party: SettlementParty;
  amount: number;
  percent: number;
}

/**
 * Largest-remainder allocation — mirrors the backend rule so the preview
 * never shows dust. Returns `null` when the input is invalid.
 */
export function allocateSettlement(
  total: number,
  parties: SettlementParty[],
): SplitAllocation[] | null {
  if (!Number.isFinite(total) || total < 0) return null;
  if (parties.length === 0) return null;
  if (parties.some((p) => !Number.isInteger(p.shareBps) || p.shareBps < 0)) {
    return null;
  }
  const shareSum = parties.reduce((acc, p) => acc + p.shareBps, 0);
  if (shareSum !== BPS_DIVISOR) return null;

  const exact = parties.map((p) => (total * p.shareBps) / BPS_DIVISOR);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = total - floored.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  const allocated = [...floored];
  for (let k = 0; k < order.length && remainder > 0; k += 1) {
    allocated[order[k].i] += 1;
    remainder -= 1;
  }

  return parties.map((party, i) => ({
    party,
    amount: allocated[i],
    percent: party.shareBps / 100,
  }));
}

function formatAmount(amount: number, unit: string): string {
  return `${amount.toLocaleString("en-US")} ${unit}`;
}

export default function SettlementSplitPreview({
  total = 0,
  parties = [],
  amountUnit = "cNGN",
  loading = false,
  error = null,
  onRetry,
}: SettlementSplitPreviewProps) {
  const allocations = React.useMemo(
    () => allocateSettlement(total, parties),
    [total, parties],
  );

  const heading = (
    <h2 className="text-base font-semibold text-text-primary">
      Settlement split preview
    </h2>
  );

  if (loading) {
    return (
      <section
        aria-label="Settlement split preview"
        aria-busy="true"
        className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
      >
        {heading}
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Loading settlement split…</span>
          <div className="h-5 w-full animate-pulse rounded-full bg-surface-muted" />
          <div className="h-12 w-full animate-pulse rounded-lg bg-surface-muted" />
          <div className="h-12 w-full animate-pulse rounded-lg bg-surface-muted" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section
        aria-label="Settlement split preview"
        className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
      >
        {heading}
        <div
          role="alert"
          className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <p className="font-medium">Could not load the settlement split.</p>
          <p className="mt-1 text-text-muted">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-md border border-danger/50 px-3 py-1.5 text-sm font-medium text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"
            >
              Try again
            </button>
          )}
        </div>
      </section>
    );
  }

  if (parties.length === 0) {
    return (
      <section
        aria-label="Settlement split preview"
        className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
      >
        {heading}
        <p className="mt-4 text-sm text-text-muted">
          No settlement parties yet. Add farmers, buyers or financiers to see
          how the settlement will be split.
        </p>
      </section>
    );
  }

  if (!allocations) {
    return (
      <section
        aria-label="Settlement split preview"
        className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
      >
        {heading}
        <p
          role="alert"
          className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          The split is invalid: party shares must be non-negative basis points
          that add up to 100%.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Settlement split preview"
      className="rounded-xl border border-border-subtle bg-surface p-4 sm:p-6"
    >
      {heading}
      <p className="mt-1 text-sm text-text-muted">
        Total settlement:{" "}
        <span className="font-medium text-text-primary">
          {formatAmount(total, amountUnit)}
        </span>
      </p>

      <div
        className="mt-4 flex h-5 w-full overflow-hidden rounded-full"
        aria-label={`Settlement split bar: ${allocations
          .map((a) => `${a.party.label} ${a.percent.toFixed(2)}%`)
          .join(", ")}`}
      >
        {allocations.map((a) => (
          <div
            key={a.party.id}
            role="meter"
            aria-label={`${a.party.label} settlement share`}
            aria-valuenow={a.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={`${a.percent.toFixed(2)}%`}
            className={`h-full ${ROLE_CLASS[a.party.role]}`}
            style={{ width: `${a.percent}%` }}
          />
        ))}
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {allocations.map((a) => (
          <li
            key={a.party.id}
            className="rounded-lg border border-border-subtle p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-text-primary">
                {a.party.label}
              </span>
              <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-text-muted">
                {ROLE_LABEL[a.party.role]}
              </span>
            </div>
            <p className="mt-2 text-sm text-text-primary">
              {formatAmount(a.amount, amountUnit)}
            </p>
            <p className="text-xs text-text-muted">
              {a.percent.toFixed(2)}% of settlement
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
