"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

export interface TradeMilestone {
  milestoneIndex: number;
  amountUsdc: string;
  dueAt: string;
  releasedAt?: string | null;
  conditionHash?: string | null;
}

type MilestoneStatus = "released" | "due" | "upcoming" | "overdue";

function getStatus(milestone: TradeMilestone, now: number): MilestoneStatus {
  if (milestone.releasedAt) return "released";
  const due = new Date(milestone.dueAt).getTime();
  if (Number.isNaN(due)) return "upcoming";
  if (due <= now) return "due";
  return "upcoming";
}

const STATUS_LABEL: Record<MilestoneStatus, string> = {
  released: "Released",
  due: "Due",
  upcoming: "Upcoming",
  overdue: "Overdue",
};

const STATUS_CLASS: Record<MilestoneStatus, string> = {
  released: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  due: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  upcoming: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  overdue: "bg-red-500/15 text-red-400 border-red-500/30",
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export interface TradeMilestoneChecklistProps {
  tradeId: string;
  /** Optional pre-fetched milestones; when omitted the component loads them. */
  milestones?: TradeMilestone[];
  /** Optional loader override, defaults to the shared api client. */
  loadMilestones?: (tradeId: string) => Promise<TradeMilestone[]>;
}

export function TradeMilestoneChecklist({
  tradeId,
  milestones: provided,
  loadMilestones,
}: TradeMilestoneChecklistProps) {
  const [milestones, setMilestones] = useState<TradeMilestone[] | null>(
    provided ?? null,
  );
  const [loading, setLoading] = useState(!provided);
  const [error, setError] = useState<string | null>(null);

  const fetchMilestones = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loader =
        loadMilestones ??
        ((id: string) => api.trades.getMilestones(id) as Promise<TradeMilestone[]>);
      const result = await loader(tradeId);
      setMilestones(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load milestones for this trade.",
      );
    } finally {
      setLoading(false);
    }
  }, [tradeId, loadMilestones]);

  useEffect(() => {
    if (provided) {
      setMilestones(provided);
      setLoading(false);
      return;
    }
    void fetchMilestones();
  }, [provided, fetchMilestones]);

  const now = Date.now();

  const ordered = useMemo(
    () =>
      [...(milestones ?? [])].sort((a, b) => a.milestoneIndex - b.milestoneIndex),
    [milestones],
  );

  const releasedCount = ordered.filter((m) => Boolean(m.releasedAt)).length;
  const progress =
    ordered.length === 0 ? 0 : Math.round((releasedCount / ordered.length) * 100);

  return (
    <section
      aria-labelledby="trade-milestone-heading"
      className="rounded-lg border border-border-default bg-bg-card p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="trade-milestone-heading"
          className="text-lg font-semibold text-text-primary"
        >
          Milestone checklist
        </h2>
        {!loading && !error && ordered.length > 0 && (
          <p className="text-sm text-text-secondary" aria-live="polite">
            {releasedCount} of {ordered.length} released
          </p>
        )}
      </div>

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center gap-3 text-sm text-text-secondary"
        >
          <svg
            className="animate-spin w-5 h-5 text-gold"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
            <path d="M22 12a10 10 0 0 0-10-10" />
          </svg>
          Loading milestones…
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void fetchMilestones()}
            className="mt-3 rounded-md border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && ordered.length === 0 && (
        <p className="mt-4 text-sm text-text-secondary">
          No milestones have been scheduled for this trade yet.
        </p>
      )}

      {!loading && !error && ordered.length > 0 && (
        <>
          <div
            className="mt-4 h-2 w-full overflow-hidden rounded-full bg-bg-elevated"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Milestone release progress"
          >
            <div
              className="h-full rounded-full bg-gold transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <ol className="mt-4 space-y-3">
            {ordered.map((milestone) => {
              const status = getStatus(milestone, now);
              return (
                <li
                  key={milestone.milestoneIndex}
                  className="flex flex-col gap-2 rounded-md border border-border-default p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                        status === "released"
                          ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                          : "border-border-default text-text-muted"
                      }`}
                    >
                      {status === "released" ? "✓" : milestone.milestoneIndex + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-text-primary">
                        Milestone {milestone.milestoneIndex + 1}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {milestone.amountUsdc} USDC · due {formatDate(milestone.dueAt)}
                        {milestone.releasedAt
                          ? ` · released ${formatDate(milestone.releasedAt)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

export default TradeMilestoneChecklist;
