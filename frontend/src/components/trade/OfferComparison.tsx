"use client";

import { useMemo, useState } from "react";

export interface OfferTerms {
  price: string;
  quantity: string;
  milestones: string;
  settlementTerms: string;
}

export interface OfferComparisonProps {
  offer: OfferTerms;
  counteroffer: OfferTerms;
  loading?: boolean;
  error?: string | null;
  onAccept?: () => void;
  onReject?: () => void;
  canRespond?: boolean;
}

type FieldKey = keyof OfferTerms;

const FIELDS: { key: FieldKey; label: string }[] = [
  { key: "price", label: "Price" },
  { key: "quantity", label: "Quantity" },
  { key: "milestones", label: "Milestones" },
  { key: "settlementTerms", label: "Settlement terms" },
];

function normalize(value: string) {
  return value.trim().toLowerCase();
}

export function OfferComparison({
  offer,
  counteroffer,
  loading = false,
  error = null,
  onAccept,
  onReject,
  canRespond = true,
}: OfferComparisonProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  const differences = useMemo(
    () => FIELDS.filter(({ key }) => normalize(offer[key]) !== normalize(counteroffer[key])),
    [offer, counteroffer],
  );

  if (loading) {
    return (
      <section
        aria-busy="true"
        aria-live="polite"
        data-testid="offer-comparison-loading"
        className="rounded-lg border border-border-default bg-bg-card p-5 text-sm text-text-secondary"
      >
        Loading offer comparison…
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        data-testid="offer-comparison-error"
        className="rounded-lg border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-400"
      >
        {error}
      </section>
    );
  }

  if (differences.length === 0) {
    return (
      <section
        data-testid="offer-comparison-empty"
        className="rounded-lg border border-border-default bg-bg-card p-5 text-sm text-text-secondary"
      >
        The counteroffer matches the original offer — no differences to review.
      </section>
    );
  }

  return (
    <section
      aria-labelledby="offer-comparison-heading"
      data-testid="offer-comparison"
      className="rounded-lg border border-border-default bg-bg-card p-5"
    >
      <h2 id="offer-comparison-heading" className="text-sm font-semibold text-text-primary">
        Offer vs counteroffer
      </h2>
      <p className="mt-1 text-xs text-text-muted">
        {differences.length} of {FIELDS.length} terms differ. Review before responding.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <caption className="sr-only">Differences between the offer and its counteroffer</caption>
          <thead>
            <tr className="text-xs uppercase tracking-wide text-text-muted">
              <th scope="col" className="py-2 pr-4 font-medium">Term</th>
              <th scope="col" className="py-2 pr-4 font-medium">Offer</th>
              <th scope="col" className="py-2 font-medium">Counteroffer</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map(({ key, label }) => {
              const changed = normalize(offer[key]) !== normalize(counteroffer[key]);
              return (
                <tr
                  key={key}
                  data-testid={`offer-row-${key}`}
                  data-changed={changed ? "true" : "false"}
                  className="border-t border-border-default"
                >
                  <th scope="row" className="py-2 pr-4 font-medium text-text-secondary">
                    {label}
                  </th>
                  <td className="py-2 pr-4 font-mono text-text-primary">{offer[key]}</td>
                  <td
                    className={
                      changed
                        ? "py-2 font-mono font-semibold text-amber-400"
                        : "py-2 font-mono text-text-primary"
                    }
                  >
                    {counteroffer[key]}
                    {changed && <span className="sr-only"> (changed)</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {canRespond ? (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-xs text-text-secondary">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              data-testid="offer-comparison-acknowledge"
              className="h-4 w-4 rounded border-border-default"
            />
            I have reviewed the differences
          </label>
          <div className="flex flex-wrap gap-3 sm:ml-auto">
            <button
              type="button"
              onClick={onReject}
              disabled={!acknowledged}
              data-testid="offer-comparison-reject"
              className="rounded-lg border border-red-500/50 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Reject counteroffer
            </button>
            <button
              type="button"
              onClick={onAccept}
              disabled={!acknowledged}
              data-testid="offer-comparison-accept"
              className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              Accept counteroffer
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-xs text-text-muted">
          Only the parties to this trade can respond to a counteroffer.
        </p>
      )}
    </section>
  );
}

export default OfferComparison;
