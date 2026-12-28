"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { signTransaction } from "@stellar/freighter-api";
import { useAuth } from "@/hooks/useAuth";
import { useTradeDetail } from "@/hooks/useTradeDetail";
import { useWallet } from "@/hooks/useWallet";
import { useWalletGuard } from "@/hooks/useWalletGuard";
import { api, ApiError } from "@/lib/api";
import { apiConfig } from "@/lib/api";
import { TxSummaryModal, type TxSummaryItem, type TxOperationDetail } from "@/components/ui/TxSummaryModal";
import { TradeNotFoundState } from "@/components/trade/TradeNotFoundState";
import { LossRatioExplanation } from "@/components/trade/LossRatioExplanation";
import { CancellationEligibilityPanel } from "@/components/trade/CancellationEligibility";

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAddress(address: string) {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function InfoCard({
  title,
  value,
  helper,
}: {
  title: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-lg border border-border-default bg-bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-text-muted">{title}</p>
      <p className="mt-3 text-lg font-semibold text-text-primary font-mono">{value}</p>
      <p className="mt-2 text-xs text-text-secondary">{helper}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    FUNDED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    SETTLED: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    DISPUTED: "bg-red-500/15 text-red-400 border-red-500/30",
    CANCELLED: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
  };
  const cls = colors[status.toUpperCase()] ?? "bg-zinc-500/15 text-zinc-400 border-zinc-500/30";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {status}
    </span>
  );
}

type UserRole = "buyer" | "seller" | "mediator" | "observer";

function deriveRole(
  walletAddress: string | null,
  buyerAddress: string,
  sellerAddress: string,
): UserRole {
  if (!walletAddress) return "observer";
  const addr = walletAddress.toLowerCase();
  if (addr === buyerAddress.toLowerCase()) return "buyer";
  if (addr === sellerAddress.toLowerCase()) return "seller";
  return "observer";
}

/**
 * Build the human-readable summary items shown in TxSummaryModal (#71).
 * These are derived from the trade object and the action being performed,
 * not from raw XDR decoding, so they are always readable.
 */
function buildSummaryItems(
  actionLabel: string,
  trade: {
    tradeId: string;
    amountCngn: string;
    buyerAddress: string;
    sellerAddress: string;
    status: string;
  },
  role: UserRole,
): TxSummaryItem[] {
  const items: TxSummaryItem[] = [
    { label: "Action", value: actionLabel },
    { label: "Trade ID", value: trade.tradeId },
    { label: "Amount", value: `${trade.amountCngn} cNGN` },
  ];

  if (role === "buyer") {
    items.push({ label: "Seller", value: trade.sellerAddress });
  } else if (role === "seller") {
    items.push({ label: "Buyer", value: trade.buyerAddress });
  }

  items.push({ label: "Current status", value: trade.status });

  return items;
}

// ─── Pending action state ─────────────────────────────────────────────────────

interface PendingAction {
  label: string;
  unsignedXdr: string;
  summaryItems: TxSummaryItem[];
  operationDetails: TxOperationDetail[];
}

/**
 * Build heuristic operation details from the action label and trade.
 * We cannot fully decode arbitrary XDR on the client without the full SDK,
 * so we produce a structured description derived from the known action type. (#483)
 */
function buildOperationDetails(
  actionLabel: string,
  trade: {
    tradeId: string;
    amountCngn: string;
    buyerAddress: string;
    sellerAddress: string;
    status: string;
  },
): TxOperationDetail[] {
  const baseFields: TxSummaryItem[] = [
    { label: "Contract", value: "Amana Escrow (Soroban)" },
    { label: "Trade ID", value: trade.tradeId },
  ];

  const actionMap: Record<string, TxOperationDetail[]> = {
    "Deposit Funds": [
      {
        type: "invokeHostFunction",
        fields: [
          ...baseFields,
          { label: "Function", value: "deposit" },
          { label: "Amount", value: `${trade.amountCngn} cNGN` },
          { label: "From (buyer)", value: trade.buyerAddress },
        ],
      },
    ],
    "Confirm Delivery": [
      {
        type: "invokeHostFunction",
        fields: [
          ...baseFields,
          { label: "Function", value: "confirm_delivery" },
          { label: "Confirming party", value: trade.buyerAddress },
        ],
      },
    ],
    "Release Funds": [
      {
        type: "invokeHostFunction",
        fields: [
          ...baseFields,
          { label: "Function", value: "release_funds" },
          { label: "Amount", value: `${trade.amountCngn} cNGN` },
          { label: "Recipient (seller)", value: trade.sellerAddress },
        ],
      },
    ],
    "Initiate Dispute": [
      {
        type: "invokeHostFunction",
        fields: [
          ...baseFields,
          { label: "Function", value: "initiate_dispute" },
          { label: "Current status", value: trade.status },
        ],
      },
    ],
  };

  return actionMap[actionLabel] ?? [
    {
      type: "invokeHostFunction",
      fields: [
        ...baseFields,
        { label: "Action", value: actionLabel },
      ],
    },
  ];
}

export default function TradeDetailPage() {
  const params = useParams<{ id: string }>();
  const tradeId = params?.id ?? "UNKNOWN";

  const { token, address, isAuthenticated, isWalletConnected } = useAuth();
  const { trade, loading, error, refetch } = useTradeDetail(tradeId);
  const { balance, asset } = useWallet();

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // #71 — pending action waits in state until user confirms in TxSummaryModal.
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  // #484 — detect wallet disconnection mid-submit to avoid duplicate transactions.
  const { disconnectedMidSubmit, clearDisconnectFlag } = useWalletGuard({
    isSubmitting: actionLoading,
    isWalletConnected: isWalletConnected,
  });

  const role: UserRole = trade
    ? deriveRole(address, trade.buyerAddress, trade.sellerAddress)
    : "observer";

  const status = (trade?.status ?? "").toUpperCase();

  /**
   * Phase 1: call the API to get the unsigned XDR, then show the summary modal.
   * Phase 2 (onConfirmSign): user approves → sign with Freighter.
   */
  async function runAction(
    label: string,
    apiCall: () => Promise<{ unsignedXdr: string }>,
  ) {
    if (!token || !trade) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { unsignedXdr } = await apiCall();
      const summaryItems = buildSummaryItems(label, trade, role);
      const operationDetails = buildOperationDetails(label, trade);
      // Stash the XDR; the modal will be opened via pendingAction state.
      setPendingAction({ label, unsignedXdr, summaryItems, operationDetails });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : `${label} failed`;
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  }

  /** Called when user clicks "Sign with Freighter" in TxSummaryModal. */
  async function onConfirmSign() {
    if (!pendingAction) return;

    const { label, unsignedXdr } = pendingAction;
    setActionLoading(true);
    setActionError(null);

    try {
      const networkPassphrase = apiConfig.getStellarNetworkPassphrase();

      const result = await signTransaction(unsignedXdr, {
        networkPassphrase,
        address: address ?? undefined,
      });

      if ("error" in result && result.error) {
        throw new Error((result.error as { message?: string }).message ?? "Signing failed");
      }

      setActionSuccess(`${label} signed successfully. Submit the transaction to Stellar to finalize.`);
      void refetch();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : `${label} failed`;
      setActionError(message);
    } finally {
      setActionLoading(false);
      setPendingAction(null);
    }
  }

  function handleDeposit() {
    void runAction("Deposit Funds", () => api.trades.deposit(token!, tradeId));
  }

  // #638 — delivery confirmation workflow: explicit confirmation step with
  // validation, authorization feedback and keyboard-accessible controls.
  const [deliveryConfirmOpen, setDeliveryConfirmOpen] = useState(false);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [deliveryNoteError, setDeliveryNoteError] = useState<string | null>(null);

  function openDeliveryConfirm() {
    setDeliveryNoteError(null);
    setDeliveryConfirmOpen(true);
  }

  function closeDeliveryConfirm() {
    if (actionLoading) return;
    setDeliveryConfirmOpen(false);
    setDeliveryNoteError(null);
  }

  function handleConfirmDelivery() {
    if (!token || !trade) return;
    if (role !== "buyer") {
      setActionError("Only the buyer can confirm delivery for this trade.");
      return;
    }
    if (status !== "FUNDED") {
      setActionError("Delivery can only be confirmed while the trade is FUNDED.");
      return;
    }
    const trimmed = deliveryNote.trim();
    if (trimmed.length > 0 && trimmed.length < 10) {
      setDeliveryNoteError("Delivery note must be at least 10 characters (or left empty).");
      return;
    }
    setDeliveryNoteError(null);
    setDeliveryConfirmOpen(false);
    void runAction("Confirm Delivery", () => api.trades.confirmDelivery(token, tradeId));
  }

  function handleReleaseFunds() {
    void runAction("Release Funds", () => api.trades.releaseFunds(token!, tradeId));
  }

  /**
   * #654 — Settlement failure recovery guidance.
   * Classifies a settlement failure so the user gets a concrete next step
   * instead of a dead-end error message.
   */
  function getSettlementRecovery(message: string): {
    title: string;
    guidance: string;
    actions: { label: string; run: () => void }[];
  } {
    const lower = message.toLowerCase();

    if (lower.includes("wallet") || lower.includes("freighter") || lower.includes("sign")) {
      return {
        title: "Wallet signing failed",
        guidance:
          "Your wallet did not sign the settlement transaction. Reconnect Freighter, make sure the correct account is selected, then retry the release.",
        actions: [
          { label: "Retry settlement", run: handleReleaseFunds },
          { label: "Reload trade", run: () => void refetch() },
        ],
      };
    }

    if (lower.includes("network") || lower.includes("timeout") || lower.includes("unavailable")) {
      return {
        title: "Network error during settlement",
        guidance:
          "The settlement request could not reach the network. No funds have moved. Check your connection and retry — the release is idempotent and safe to repeat.",
        actions: [
          { label: "Retry settlement", run: handleReleaseFunds },
          { label: "Reload trade", run: () => void refetch() },
        ],
      };
    }

    if (lower.includes("unauthor") || lower.includes("forbidden") || lower.includes("403")) {
      return {
        title: "Not authorized to settle",
        guidance:
          "Only the seller of this trade can release escrowed funds. Sign in with the seller wallet, or ask the seller to complete settlement.",
        actions: [{ label: "Reload trade", run: () => void refetch() }],
      };
    }

    if (lower.includes("status") || lower.includes("already") || lower.includes("settled")) {
      return {
        title: "Trade is no longer settleable",
        guidance:
          "This trade has already been settled, cancelled, or moved to another state. Reload the trade to see its current status before trying again.",
        actions: [{ label: "Reload trade", run: () => void refetch() }],
      };
    }

    return {
      title: "Settlement failed",
      guidance:
        "The release could not be completed and escrow is unchanged. Retry the settlement; if it keeps failing, open a dispute so a mediator can review the trade.",
      actions: [
        { label: "Retry settlement", run: handleReleaseFunds },
        { label: "Reload trade", run: () => void refetch() },
      ],
    };
  }

  function handleInitiateDispute() {
    const reason = window.prompt("Enter dispute reason (min 10 characters):");
    if (!reason || reason.length < 10) {
      setActionError("Dispute reason must be at least 10 characters.");
      return;
    }
    void runAction("Initiate Dispute", () =>
      api.trades.initiateDispute(token!, tradeId, reason, "other"),
    );
  }

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto">
      {/* #71 — Transaction summary modal shown before Freighter signing */}
      <TxSummaryModal
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        actionLabel={pendingAction?.label ?? ""}
        items={pendingAction?.summaryItems ?? []}
        operationDetails={pendingAction?.operationDetails}
        onConfirm={() => void onConfirmSign()}
        loading={actionLoading}
      />

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-text-primary">Trade Details</h1>
        <Link
          href="/trades"
          className="px-3 py-1.5 rounded-md border border-border-default hover:border-border-hover text-text-secondary hover:text-text-primary transition-colors"
        >
          Back to Trades
        </Link>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <svg className="animate-spin w-8 h-8 text-gold" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
            <path d="M12 2a10 10 0 0 1 10 10" />
          </svg>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-lg border border-status-danger/20 bg-red-500/10 px-4 py-3 text-center">
          <p className="text-status-danger text-sm">{error}</p>
          <button
            onClick={() => void refetch()}
            className="mt-2 text-xs underline text-text-secondary hover:text-text-primary"
          >
            Retry
          </button>
        </div>
      )}

      {/* Trade data */}
      {!loading && !error && trade && (
        <div className="space-y-6">
          {/* Identity row */}
          <div className="rounded-lg border border-border-default bg-bg-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">Trade ID</p>
                <p className="mt-2 text-xl font-semibold text-text-primary font-mono">{trade.tradeId}</p>
                <p className="mt-2 text-xs text-text-muted">Created: {formatDate(trade.createdAt)}</p>
                <p className="mt-1 text-xs text-text-muted">Updated: {formatDate(trade.updatedAt)}</p>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-2">
                <StatusBadge status={trade.status} />
                {role !== "observer" && (
                  <span className="text-xs text-text-muted capitalize">Your role: {role}</span>
                )}
              </div>
            </div>
          </div>

          {/* Wallet balance */}
          {isAuthenticated && balance !== null && (
            <div className="rounded-lg border border-border-default bg-bg-card p-4 flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-text-muted">Wallet Balance</p>
              <p className="text-sm font-semibold text-text-primary">
                {balance} {asset}
              </p>
            </div>
          )}

          {/* On-chain + off-chain status panel */}
          <div className="rounded-lg border border-border-default bg-bg-card p-5 space-y-3">
            <p className="text-xs uppercase tracking-wide text-text-muted mb-3">Contract State</p>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-text-muted">Off-chain (Prisma):</span>{" "}
                <span className="font-medium text-text-primary capitalize">{trade.status.toLowerCase()}</span>
              </div>
              <div>
                <span className="text-text-muted">On-chain (Soroban):</span>{" "}
                <span className="font-medium text-text-primary capitalize">{trade.status.toLowerCase()}</span>
              </div>
            </div>
          </div>

          {/* Financial summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <InfoCard title="Amount" value={`${trade.amountCngn} cNGN`} helper="Total trade value" />
            <InfoCard title="Buyer" value={formatAddress(trade.buyerAddress)} helper="Buyer wallet address" />
            <InfoCard title="Seller" value={formatAddress(trade.sellerAddress)} helper="Seller wallet address" />
          </div>

          {/* #489 — Loss-ratio explanation visualization */}
          <LossRatioExplanation
            buyerLossBps={trade.buyerLossBps}
            sellerLossBps={trade.sellerLossBps}
            platformFeeBps={100}
            totalAmount={
              trade.amountCngn ? parseFloat(trade.amountCngn) : undefined
            }
            amountUnit="cNGN"
            buyerLabel={`Buyer (${formatAddress(trade.buyerAddress)})`}
            sellerLabel={`Seller (${formatAddress(trade.sellerAddress)})`}
          />

          {/* Action feedback */}
          {actionError && (
            <div className="rounded-lg border border-status-danger/20 bg-red-500/10 px-4 py-3 text-sm text-status-danger">
              {actionError}
            </div>
          )}
          {/* #484 — wallet disconnected mid-submit: preserve form, surface recoverable error */}
          {disconnectedMidSubmit && (
            <div
              role="alert"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm"
            >
              <p className="font-semibold text-amber-400">Wallet disconnected during submission</p>
              <p className="mt-1 text-text-secondary">
                Your wallet disconnected before the transaction was signed. No funds were moved.
                Reconnect your wallet and try again — your trade details are preserved.
              </p>
              <button
                type="button"
                onClick={() => {
                  clearDisconnectFlag();
                  setActionError(null);
                }}
                className="mt-2 text-xs underline text-amber-400 hover:text-amber-300"
              >
                Dismiss
              </button>
            </div>
          )}
          {actionSuccess && (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
              {actionSuccess}
            </div>
          )}

          {/* Role-based action buttons */}
          {isAuthenticated && (
            <div className="rounded-lg border border-border-default bg-bg-card p-5">
              <p className="text-xs uppercase tracking-wide text-text-muted mb-4">Actions</p>
              <div className="flex flex-wrap gap-3">
                {role === "buyer" && status === "PENDING" && (
                  <button
                    onClick={handleDeposit}
                    disabled={actionLoading}
                    data-testid="action-deposit"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading ? "Processing…" : "Deposit Funds"}
                  </button>
                )}

                {role === "buyer" && status === "FUNDED" && (
                  <button
                    type="button"
                    onClick={openDeliveryConfirm}
                    disabled={actionLoading}
                    aria-haspopup="dialog"
                    aria-expanded={deliveryConfirmOpen}
                    data-testid="action-confirm-delivery"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading ? "Processing…" : "Confirm Delivery"}
                  </button>
                )}

                {role === "seller" && (status === "FUNDED" || status === "CONFIRMED") && (
                  <button
                    onClick={handleReleaseFunds}
                    disabled={actionLoading}
                    data-testid="action-release-funds"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading ? "Processing…" : "Release Funds"}
                  </button>
                )}

                {(role === "buyer" || role === "seller") && status === "FUNDED" && (
                  <button
                    onClick={handleInitiateDispute}
                    disabled={actionLoading}
                    data-testid="action-dispute"
                    className="rounded-lg border border-red-500/50 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Initiate Dispute
                  </button>
                )}

                {role === "mediator" && status === "DISPUTED" && (
                  <p className="text-sm text-text-secondary">
                    Mediation controls are available in the{" "}
                    <Link href="/mediator/disputes" className="underline text-gold hover:text-gold-hover">
                      Mediator Panel
                    </Link>
                    .
                  </p>
                )}

                {role === "observer" && (
                  <p className="text-sm text-text-muted">No actions available — you are not a party to this trade.</p>
                )}

                {(status === "SETTLED" || status === "CANCELLED") && (
                  <p className="text-sm text-text-muted">This trade is {status.toLowerCase()} and no further actions are available.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Not found */}
      {!loading && !error && !trade && <TradeNotFoundState tradeId={tradeId} />}
    </div>
  );
}
