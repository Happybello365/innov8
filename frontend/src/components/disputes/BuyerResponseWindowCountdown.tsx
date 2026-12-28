"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export interface EvidenceRequest {
  id: number;
  tradeId: string;
  requestedBy: string;
  requestedFrom: string;
  message: string;
  dueAt: string;
  status: "OPEN" | "FULFILLED" | "CANCELLED";
  createdAt: string;
}

export type CountdownState = "loading" | "empty" | "success" | "failure";

export interface BuyerResponseWindowCountdownProps {
  /** Wallet address of the connected buyer. */
  buyerAddress: string;
  /** Dispute id whose open evidence requests are shown. */
  disputeId: number | string;
  /** Injectable fetch for tests; defaults to global fetch. */
  fetcher?: typeof fetch;
  /** Injectable clock for tests; defaults to Date.now. */
  now?: () => number;
  /** Poll interval in ms (0 disables polling). */
  pollIntervalMs?: number;
}

const DEFAULT_POLL_MS = 30_000;

export function formatRemaining(ms: number): string {
  if (ms <= 0) return "Expired";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function isExpired(dueAt: string, nowMs: number): boolean {
  const due = Date.parse(dueAt);
  if (Number.isNaN(due)) return true;
  return due - nowMs <= 0;
}

/**
 * Buyer response window countdown.
 *
 * Shows the remaining time a buyer has to respond to each open mediator
 * evidence request on a dispute. Handles loading, empty, success and failure
 * states, is keyboard accessible and responsive.
 */
export default function BuyerResponseWindowCountdown({
  buyerAddress,
  disputeId,
  fetcher,
  now = Date.now,
  pollIntervalMs = DEFAULT_POLL_MS,
}: BuyerResponseWindowCountdownProps) {
  const [state, setState] = useState<CountdownState>("loading");
  const [requests, setRequests] = useState<EvidenceRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => now());

  const normalizedBuyer = buyerAddress.trim().toLowerCase();

  const load = useCallback(async () => {
    if (!normalizedBuyer) {
      setState("failure");
      setError("Connect a buyer wallet to view your response window.");
      return;
    }
    setState((prev) => (prev === "success" ? prev : "loading"));
    setError(null);
    try {
      const doFetch = fetcher ?? fetch;
      const res = await doFetch(
        `/api/disputes/${encodeURIComponent(String(disputeId))}/evidence-requests`,
        { headers: { Accept: "application/json" } },
      );
      if (res.status === 401 || res.status === 403) {
        setState("failure");
        setError("You are not authorized to view this dispute's response window.");
        return;
      }
      if (!res.ok) {
        setState("failure");
        setError("Could not load your response window. Please try again.");
        return;
      }
      const body = (await res.json()) as
        | EvidenceRequest[]
        | { openEvidenceRequests?: EvidenceRequest[] };
      const all = Array.isArray(body)
        ? body
        : Array.isArray(body?.openEvidenceRequests)
          ? body.openEvidenceRequests
          : [];
      const mine = all.filter(
        (r) =>
          r.status === "OPEN" &&
          r.requestedFrom.trim().toLowerCase() === normalizedBuyer,
      );
      setRequests(mine);
      setState(mine.length === 0 ? "empty" : "success");
    } catch {
      setState("failure");
      setError("Network error while loading your response window.");
    }
  }, [disputeId, normalizedBuyer, fetcher]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(now()), 1000);
    return () => window.clearInterval(tick);
  }, [now]);

  useEffect(() => {
    if (!pollIntervalMs || pollIntervalMs <= 0) return;
    const poll = window.setInterval(() => void load(), pollIntervalMs);
    return () => window.clearInterval(poll);
  }, [load, pollIntervalMs]);

  const sorted = useMemo(
    () =>
      [...requests].sort(
        (a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt),
      ),
    [requests],
  );

  return (
    <section
      aria-labelledby="buyer-response-window-heading"
      aria-live="polite"
      className="w-full rounded-lg border border-neutral-200 bg-white p-4 sm:p-6"
    >
      <h2
        id="buyer-response-window-heading"
        className="text-base font-semibold text-neutral-900 sm:text-lg"
      >
        Response window
      </h2>

      {state === "loading" && (
        <p role="status" data-testid="response-window-loading" className="mt-3 text-sm text-neutral-600">
          Loading your response window…
        </p>
      )}

      {state === "failure" && (
        <div role="alert" data-testid="response-window-failure" className="mt-3 space-y-2">
          <p className="text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Retry
          </button>
        </div>
      )}

      {state === "empty" && (
        <p data-testid="response-window-empty" className="mt-3 text-sm text-neutral-600">
          No open evidence requests. You have nothing to respond to right now.
        </p>
      )}

      {state === "success" && (
        <ul data-testid="response-window-list" className="mt-3 space-y-3">
          {sorted.map((request) => {
            const expired = isExpired(request.dueAt, nowMs);
            const remaining = formatRemaining(Date.parse(request.dueAt) - nowMs);
            return (
              <li
                key={request.id}
                className="rounded border border-neutral-200 p-3 sm:flex sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm text-neutral-900 break-words">{request.message}</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Due {new Date(request.dueAt).toLocaleString()}
                  </p>
                </div>
                <p
                  data-testid={`response-window-remaining-${request.id}`}
                  className={
                    expired
                      ? "mt-2 shrink-0 text-sm font-semibold text-red-700 sm:mt-0"
                      : "mt-2 shrink-0 text-sm font-semibold text-neutral-900 sm:mt-0"
                  }
                >
                  {expired ? "Expired" : `Time remaining: ${remaining}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
