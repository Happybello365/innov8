"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface SettlementReceiptData {
  tradeId: string;
  status: string;
  amountCngn: string;
  buyerAddress: string;
  sellerAddress: string;
  settledAt?: string | null;
  txHash?: string | null;
}

type ReceiptState = "loading" | "empty" | "success" | "error";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAddress(address?: string | null) {
  if (!address) return "—";
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function buildReceiptText(data: SettlementReceiptData) {
  return [
    "innov8 — Settlement Receipt",
    `Trade ID: ${data.tradeId}`,
    `Status: ${data.status}`,
    `Amount: ${data.amountCngn} cNGN`,
    `Buyer: ${data.buyerAddress}`,
    `Seller: ${data.sellerAddress}`,
    `Settled at: ${formatDate(data.settledAt)}`,
    `Transaction: ${data.txHash ?? "—"}`,
  ].join("\n");
}

export interface SettlementReceiptProps {
  tradeId: string;
  /** Loads the receipt payload. Rejecting puts the component in its failure state. */
  loadReceipt: (tradeId: string) => Promise<SettlementReceiptData | null>;
  /** Optional override used by tests to force a state. */
  initialState?: ReceiptState;
}

export function SettlementReceipt({
  tradeId,
  loadReceipt,
  initialState,
}: SettlementReceiptProps) {
  const [state, setState] = useState<ReceiptState>(initialState ?? "loading");
  const [receipt, setReceipt] = useState<SettlementReceiptData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const fetchReceipt = useCallback(async () => {
    if (!tradeId || !tradeId.trim()) {
      setState("error");
      setErrorMessage("A trade ID is required to generate a settlement receipt.");
      return;
    }
    setState("loading");
    setErrorMessage(null);
    try {
      const data = await loadReceipt(tradeId);
      if (!mounted.current) return;
      if (!data) {
        setReceipt(null);
        setState("empty");
        return;
      }
      setReceipt(data);
      setState("success");
    } catch (err) {
      if (!mounted.current) return;
      setReceipt(null);
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : "Unable to load the settlement receipt. Please try again.",
      );
      setState("error");
    }
  }, [loadReceipt, tradeId]);

  useEffect(() => {
    if (initialState) return;
    void fetchReceipt();
  }, [fetchReceipt, initialState]);

  const handleDownload = useCallback(() => {
    if (!receipt) return;
    const blob = new Blob([buildReceiptText(receipt)], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `settlement-receipt-${receipt.tradeId}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setDownloaded(true);
  }, [receipt]);

  return (
    <section
      aria-labelledby="settlement-receipt-heading"
      className="rounded-lg border border-border-default bg-bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="settlement-receipt-heading"
          className="text-sm font-semibold uppercase tracking-wide text-text-muted"
        >
          Settlement Receipt
        </h2>
        {state === "success" && (
          <button
            type="button"
            onClick={handleDownload}
            data-testid="receipt-download"
            className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            Download receipt
          </button>
        )}
      </div>

      {state === "loading" && (
        <div
          role="status"
          aria-live="polite"
          data-testid="receipt-loading"
          className="mt-4 flex items-center gap-3 text-sm text-text-secondary"
        >
          <svg
            className="h-5 w-5 animate-spin text-gold"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
            <path d="M22 12a10 10 0 0 0-10-10" />
          </svg>
          Preparing your settlement receipt…
        </div>
      )}

      {state === "empty" && (
        <div
          role="status"
          data-testid="receipt-empty"
          className="mt-4 rounded-lg border border-border-default bg-surface-2 px-4 py-3 text-sm text-text-secondary"
        >
          No settlement receipt is available yet. A receipt is generated once this
          trade has been settled.
        </div>
      )}

      {state === "error" && (
        <div
          role="alert"
          data-testid="receipt-error"
          className="mt-4 rounded-lg border border-status-danger/20 bg-red-500/10 px-4 py-3 text-sm text-status-danger"
        >
          <p>{errorMessage ?? "Unable to load the settlement receipt."}</p>
          <button
            type="button"
            onClick={() => void fetchReceipt()}
            data-testid="receipt-retry"
            className="mt-2 text-xs underline hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            Try again
          </button>
        </div>
      )}

      {state === "success" && receipt && (
        <div data-testid="receipt-success" className="mt-4">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Trade ID</dt>
              <dd className="mt-1 font-mono text-sm text-text-primary">{receipt.tradeId}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Status</dt>
              <dd className="mt-1 text-sm capitalize text-text-primary">
                {receipt.status.toLowerCase()}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Amount</dt>
              <dd className="mt-1 font-mono text-sm text-text-primary">
                {receipt.amountCngn} cNGN
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Settled at</dt>
              <dd className="mt-1 text-sm text-text-primary">
                {formatDate(receipt.settledAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Buyer</dt>
              <dd className="mt-1 font-mono text-sm text-text-primary">
                {formatAddress(receipt.buyerAddress)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-text-muted">Seller</dt>
              <dd className="mt-1 font-mono text-sm text-text-primary">
                {formatAddress(receipt.sellerAddress)}
              </dd>
            </div>
          </dl>
          {downloaded && (
            <p role="status" className="mt-3 text-xs text-emerald-400">
              Receipt downloaded.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default SettlementReceipt;
