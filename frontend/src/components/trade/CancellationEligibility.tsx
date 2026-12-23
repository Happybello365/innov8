"use client";

/**
 * #649 — Trade cancellation eligibility explanation.
 *
 * Reuses the existing trade status/role domain rules to explain, in plain
 * language, why a trade can or cannot be cancelled by the current user.
 */

export type TradeRole = "buyer" | "seller" | "mediator" | "observer";

export interface CancellationEligibility {
  eligible: boolean;
  /** Short headline shown to the user. */
  headline: string;
  /** Ordered reasons explaining the decision. */
  reasons: string[];
}

/** Statuses from which a trade may still be cancelled. */
const CANCELLABLE_STATUSES = ["PENDING", "CREATED"] as const;

/** Statuses that are terminal and can never be cancelled. */
const TERMINAL_STATUSES = ["SETTLED", "CANCELLED", "EXPIRED"] as const;

/**
 * Pure domain rule: can `role` cancel a trade in `status`?
 * Kept side-effect free so it can be unit tested and reused elsewhere.
 */
export function getCancellationEligibility(
  status: string,
  role: TradeRole,
): CancellationEligibility {
  const normalized = (status ?? "").toUpperCase();

  if (TERMINAL_STATUSES.includes(normalized as (typeof TERMINAL_STATUSES)[number])) {
    return {
      eligible: false,
      headline: "This trade can no longer be cancelled",
      reasons: [
        `The trade is already ${normalized.toLowerCase()}, so no further actions are available.`,
      ],
    };
  }

  if (role === "observer") {
    return {
      eligible: false,
      headline: "You cannot cancel this trade",
      reasons: ["Only the buyer or seller of a trade can cancel it."],
    };
  }

  if (role === "mediator") {
    return {
      eligible: false,
      headline: "You cannot cancel this trade",
      reasons: [
        "Mediators resolve disputes and cannot cancel a trade directly.",
      ],
    };
  }

  if (!CANCELLABLE_STATUSES.includes(normalized as (typeof CANCELLABLE_STATUSES)[number])) {
    return {
      eligible: false,
      headline: "This trade can no longer be cancelled",
      reasons: [
        `The trade is ${normalized.toLowerCase()}. Cancellation is only possible before funds are deposited.`,
      ],
    };
  }

  return {
    eligible: true,
    headline: "This trade can be cancelled",
    reasons: [
      `The trade is ${normalized.toLowerCase()} and no funds have been deposited yet.`,
      `As the ${role}, you can cancel this trade.`,
    ],
  };
}

export function CancellationEligibilityPanel({
  status,
  role,
  loading = false,
  error = null,
}: {
  status: string;
  role: TradeRole;
  loading?: boolean;
  error?: string | null;
}) {
  if (loading) {
    return (
      <section
        aria-busy="true"
        aria-live="polite"
        data-testid="cancellation-eligibility"
        className="rounded-lg border border-border-default bg-bg-card p-5"
      >
        <p className="text-xs uppercase tracking-wide text-text-muted">
          Cancellation eligibility
        </p>
        <p className="mt-3 text-sm text-text-secondary">
          Checking whether this trade can be cancelled…
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        data-testid="cancellation-eligibility"
        className="rounded-lg border border-status-danger/20 bg-red-500/10 p-5"
      >
        <p className="text-xs uppercase tracking-wide text-text-muted">
          Cancellation eligibility
        </p>
        <p className="mt-3 text-sm text-status-danger">{error}</p>
      </section>
    );
  }

  const { eligible, headline, reasons } = getCancellationEligibility(status, role);

  return (
    <section
      aria-live="polite"
      data-testid="cancellation-eligibility"
      className="rounded-lg border border-border-default bg-bg-card p-5"
    >
      <p className="text-xs uppercase tracking-wide text-text-muted">
        Cancellation eligibility
      </p>
      <p
        className={`mt-3 text-sm font-semibold ${
          eligible ? "text-emerald-400" : "text-text-primary"
        }`}
      >
        {headline}
      </p>
      {reasons.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">
          No cancellation information is available for this trade.
        </p>
      ) : (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
