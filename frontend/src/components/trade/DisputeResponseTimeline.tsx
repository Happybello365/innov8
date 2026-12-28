"use client";

/**
 * DisputeResponseTimeline (#642)
 *
 * Frontend timeline for dispute response submissions. Renders the ordered
 * list of responses submitted by the parties to a dispute, with explicit
 * loading, empty, success and failure states.
 *
 * Accessibility:
 * - `<ol role="list" aria-label="Dispute response timeline">` so screen
 *   readers announce the list semantics.
 * - Each entry is an `<li>` with a visually-hidden status prefix.
 * - `<time dateTime={iso}>` for machine-readable timestamps.
 * - Live region (`role="status" aria-live="polite"`) announces state changes.
 * - Keyboard accessible: the retry control is a native `<button>`.
 */

import React from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type DisputeResponseStatus = "loading" | "empty" | "success" | "error";

export interface DisputeResponseEntry {
  id: string;
  /** Display name or wallet of the responding party. */
  author: string;
  /** Free-text response body submitted by the party. */
  message: string;
  /** ISO-8601 datetime string. */
  submittedAt: string;
  /** Optional link to attached evidence (e.g. IPFS CID). */
  evidenceCid?: string;
}

export interface DisputeResponseTimelineProps {
  status: DisputeResponseStatus;
  responses?: DisputeResponseEntry[];
  /** Error message shown in the failure state. */
  errorMessage?: string;
  /** Retry handler wired to the failure-state button. */
  onRetry?: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

// ─── Main component ───────────────────────────────────────────────────────────

export function DisputeResponseTimeline({
  status,
  responses = [],
  errorMessage,
  onRetry,
}: DisputeResponseTimelineProps) {
  return (
    <section
      aria-labelledby="dispute-response-timeline-heading"
      className="bg-card rounded-xl border border-border-default p-6 shadow-card"
    >
      <h2
        id="dispute-response-timeline-heading"
        className="text-sm font-semibold text-text-secondary tracking-wide uppercase mb-4"
      >
        Dispute Responses
      </h2>

      {/* Live region announces the current state to assistive technology */}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {status === "loading" && "Loading dispute responses."}
        {status === "empty" && "No dispute responses have been submitted yet."}
        {status === "success" &&
          `${responses.length} dispute response${responses.length === 1 ? "" : "s"} loaded.`}
        {status === "error" && "Failed to load dispute responses."}
      </p>

      {status === "loading" && (
        <div className="space-y-3" data-testid="dispute-response-loading">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-16 rounded-lg bg-bg-elevated animate-pulse"
              aria-hidden
            />
          ))}
        </div>
      )}

      {status === "empty" && (
        <p
          className="text-sm text-text-muted"
          data-testid="dispute-response-empty"
        >
          No responses have been submitted for this dispute yet.
        </p>
      )}

      {status === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/30 bg-status-danger/10 p-4"
          data-testid="dispute-response-error"
        >
          <p className="text-sm text-status-danger font-medium">
            {errorMessage ?? "Couldn't load dispute responses."}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-md border border-border-default bg-bg-elevated px-3 py-1.5 text-sm text-text-primary hover:bg-bg-input transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {status === "success" && responses.length > 0 && (
        <ol
          role="list"
          aria-label="Dispute response timeline"
          className="space-y-4"
          data-testid="dispute-response-list"
        >
          {responses.map((entry, index) => (
            <li
              key={entry.id}
              className="relative border-l-2 border-border-default pl-4"
            >
              <span className="sr-only">
                Response {index + 1} of {responses.length}:
              </span>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-text-primary">
                  {entry.author}
                </span>
                <time
                  dateTime={entry.submittedAt}
                  className="text-xs text-text-muted"
                >
                  {formatTimestamp(entry.submittedAt)}
                </time>
              </div>
              <p className="mt-1 text-sm text-text-secondary whitespace-pre-wrap break-words">
                {entry.message}
              </p>
              {entry.evidenceCid && (
                <p className="mt-1 text-xs text-text-muted break-all">
                  Evidence: {entry.evidenceCid}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default DisputeResponseTimeline;
