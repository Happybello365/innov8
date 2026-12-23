"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { isForbiddenError } from "@/lib/errorHandler";
import { ErrorState } from "@/components/ui/ErrorState";
import { ForbiddenState } from "@/components/ui/ForbiddenState";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Button } from "@/components/ui/Button";

export interface BulkMilestoneItem {
  tradeId: string;
  milestoneIndex: number;
  label?: string;
  amount?: string;
  dueAt?: string;
  status: "PENDING" | "DUE" | "RELEASED" | "CANCELLED";
}

export interface BulkMilestoneReviewProps {
  token: string | null;
  isAdmin: boolean;
  /** Optional pre-selected trade ids used to scope the review queue. */
  tradeIds?: string[];
  onSubmitted?: (released: BulkMilestoneItem[]) => void;
}

type Phase = "loading" | "empty" | "ready" | "success" | "error";

const MAX_BATCH = 50;

/**
 * Bulk milestone update review screen (#653).
 *
 * Lets an admin review every due escrow milestone across trades, select the
 * ones to release, and submit them as a single batch. Validation mirrors the
 * backend rule that only DUE milestones may be released and that a batch is
 * capped at MAX_BATCH entries.
 */
export function BulkMilestoneReview({
  token,
  isAdmin,
  tradeIds,
  onSubmitted,
}: BulkMilestoneReviewProps) {
  const [items, setItems] = useState<BulkMilestoneItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const keyOf = (item: BulkMilestoneItem) => `${item.tradeId}:${item.milestoneIndex}`;

  const load = useCallback(async () => {
    if (!token || !isAdmin) {
      setPhase("empty");
      return;
    }
    setPhase("loading");
    setError(null);
    setForbidden(false);
    try {
      const response = await api.adminMilestones.listDue(token, { tradeIds });
      const due = (response.items ?? []).filter((m) => m.status === "DUE");
      setItems(due);
      setSelected(new Set());
      setPhase(due.length === 0 ? "empty" : "ready");
    } catch (err) {
      if (err instanceof ApiError && isForbiddenError(err)) {
        setForbidden(true);
        setPhase("error");
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to load milestones");
      setPhase("error");
    }
  }, [token, isAdmin, tradeIds]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (item: BulkMilestoneItem) => {
    const key = keyOf(item);
    setValidationError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const selectedItems = useMemo(
    () => items.filter((item) => selected.has(keyOf(item))),
    [items, selected],
  );

  const validate = (): string | null => {
    if (selectedItems.length === 0) {
      return "Select at least one milestone to release.";
    }
    if (selectedItems.length > MAX_BATCH) {
      return `You can release at most ${MAX_BATCH} milestones at once.`;
    }
    const invalid = selectedItems.find((item) => item.status !== "DUE");
    if (invalid) {
      return `Milestone ${invalid.milestoneIndex} on trade ${invalid.tradeId} is not due.`;
    }
    return null;
  };

  const submit = async () => {
    const problem = validate();
    if (problem) {
      setValidationError(problem);
      return;
    }
    if (!token) {
      setValidationError("You must be signed in to release milestones.");
      return;
    }
    setSubmitting(true);
    setValidationError(null);
    try {
      await api.adminMilestones.releaseBatch(
        token,
        selectedItems.map((item) => ({
          tradeId: item.tradeId,
          milestoneIndex: item.milestoneIndex,
        })),
      );
      setPhase("success");
      onSubmitted?.(selectedItems);
    } catch (err) {
      if (err instanceof ApiError && isForbiddenError(err)) {
        setForbidden(true);
        setPhase("error");
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to release milestones");
      setPhase("error");
    } finally {
      setSubmitting(false);
    }
  };

  if (forbidden) {
    return <ForbiddenState message="You do not have permission to release milestones." />;
  }

  if (phase === "loading") {
    return <SkeletonList rows={4} />;
  }

  if (phase === "error") {
    return (
      <ErrorState
        title="Could not load milestones"
        message={error ?? "Something went wrong."}
        onRetry={() => void load()}
      />
    );
  }

  if (phase === "empty") {
    return (
      <div className="text-center py-12 text-text-secondary" role="status">
        No due milestones to review.
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="p-6 bg-bg-elevated rounded-lg border border-border-default" role="status">
        <h2 className="text-lg font-semibold text-text-primary mb-2">
          Milestones released
        </h2>
        <p className="text-sm text-text-secondary mb-4">
          {selectedItems.length} milestone{selectedItems.length === 1 ? "" : "s"} released.
        </p>
        <Button variant="secondary" onClick={() => void load()}>
          Review more
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="bulk-milestone-heading" className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="bulk-milestone-heading" className="text-lg font-semibold text-text-primary">
          Bulk milestone update review
        </h2>
        <span className="text-sm text-text-secondary" aria-live="polite">
          {selectedItems.length} of {items.length} selected
        </span>
      </div>

      <ul className="space-y-3">
        {items.map((item) => {
          const key = keyOf(item);
          const checked = selected.has(key);
          const inputId = `milestone-${key}`;
          return (
            <li
              key={key}
              className="p-4 bg-bg-elevated rounded-lg border border-border-default"
            >
              <label htmlFor={inputId} className="flex items-start gap-3 cursor-pointer">
                <input
                  id={inputId}
                  type="checkbox"
                  className="mt-1 h-4 w-4"
                  checked={checked}
                  onChange={() => toggle(item)}
                  aria-describedby={`${inputId}-meta`}
                />
                <span className="flex-1 min-w-0">
                  <span className="block font-mono text-sm text-text-primary">
                    Trade {item.tradeId} · Milestone {item.milestoneIndex}
                  </span>
                  <span id={`${inputId}-meta`} className="block text-sm text-text-secondary">
                    {item.label ?? "Escrow milestone"}
                    {item.amount ? ` · ${item.amount}` : ""}
                    {item.dueAt ? ` · due ${item.dueAt}` : ""}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {validationError && (
        <p role="alert" className="text-sm text-red-500">
          {validationError}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          onClick={() => setSelected(new Set())}
          disabled={submitting || selectedItems.length === 0}
        >
          Clear selection
        </Button>
        <Button onClick={() => void submit()} disabled={submitting}>
          {submitting ? "Releasing…" : `Release ${selectedItems.length} milestone(s)`}
        </Button>
      </div>
    </section>
  );
}

export default BulkMilestoneReview;
