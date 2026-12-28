"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { StrKey } from "@stellar/stellar-sdk";
import * as freighter from "@stellar/freighter-api";
import { signTransaction } from "@stellar/freighter-api";
import {
  checkWalletNetwork,
  signWithTimeout,
  SigningTimeoutError,
  NetworkMismatchError,
} from "@/lib/wallet/signing";
import { WalletStateCallout } from "@/components/wallet/WalletStateCallout";
import { discardDraft } from "@/lib/tradeDraft";
import { useTrade } from "../TradeContext";
import { useAuth } from "@/hooks/useAuth";
import { api, apiConfig, ApiError } from "@/lib/api";
import { createTradeInputSchema, fieldErrors } from "@/lib/domain-schemas/trade";
import Link from "next/link";
import { LegalDisclaimerModal } from "@/components/ui/LegalDisclaimerModal";
import { useOffline } from "@/hooks/useOffline";
import { useOfflineQueueStore } from "@/stores/offlineQueueStore";
import { useToast, TOAST_CONTRACT } from "@/hooks/useToast";
import { shouldDedup, registerAction } from "@/lib/actionDedup";
import { generateIdempotencyKey } from "@/lib/idempotency";
import { saveTemplate } from "@/lib/tradeTemplates";
import { usePathPaymentQuote } from "@/hooks/usePathPaymentQuote";
import { ConversionPreview } from "@/components/trade/ConversionPreview";
import { useWalletGuard } from "@/hooks/useWalletGuard";

type Row = { label: string; value: string };

function ReviewRow({ label, value }: Row) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-border-default last:border-0">
      <span className="text-sm text-text-secondary">{label}</span>
      <span className="text-sm text-text-primary font-medium text-right max-w-[60%] break-all">{value}</span>
    </div>
  );
}

function SaveAsTemplate() {
  const { data } = useTrade();
  const [expanded, setExpanded] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (!templateName.trim()) return;
    setSaving(true);
    saveTemplate(templateName.trim(), {
      commodity: data.commodity,
      quantity: data.quantity,
      unit: data.unit,
      pricePerUnit: data.pricePerUnit,
      currency: data.currency,
      sellerAddress: data.sellerAddress,
      buyerRatio: data.buyerRatio,
      sellerRatio: data.sellerRatio,
      deliveryDays: data.deliveryDays,
      notes: data.notes,
    });
    setSaving(false);
    setSaved(true);
    setTemplateName("");
    setTimeout(() => {
      setSaved(false);
      setExpanded(false);
    }, 2000);
  };

  const handleCancel = () => {
    setExpanded(false);
    setTemplateName("");
    setSaved(false);
  };

  if (!expanded) {
    return (
      <div className="flex justify-start">
        <button
          type="button"
          data-testid="save-template-btn"
          onClick={() => setExpanded(true)}
          className="text-sm text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <polyline points="17 21 17 13 7 13 7 21" />
            <polyline points="7 3 7 8 15 8" />
          </svg>
          Save as template
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-bg-elevated border border-border-default px-4 py-3 flex flex-col gap-3">
      <p className="text-sm text-text-secondary font-medium">Save this trade as a template</p>
      {saved ? (
        <p className="text-sm text-emerald font-medium">Template saved!</p>
      ) : (
        <>
          <input
            type="text"
            data-testid="template-name-input"
            placeholder="e.g. Maize 500kg trade"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            className="bg-bg-input border border-border-default rounded-md px-4 py-2.5 text-text-primary text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !templateName.trim()}
              className="flex-1 h-9 rounded-full bg-gradient-gold-cta text-text-inverse text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="flex-1 h-9 rounded-full border border-border-default text-text-secondary text-sm hover:border-border-hover transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function Step3Review() {
  const router = useRouter();
  const { data, setStep } = useTrade();
  const { token, isAuthenticated, connectWallet, authenticate, isWalletConnected } = useAuth();
  const { isOffline } = useOffline();
  const enqueue = useOfflineQueueStore((s) => s.enqueue);
  const pendingCount = useOfflineQueueStore((s) => s.queue.length);
  const { addToast, addToastWithCorrelation, updateToast } = useToast();
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [tradeId, setTradeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [networkMismatch, setNetworkMismatch] = useState<{ expected: string; actual: string } | null>(null);
  const [signingTimedOut, setSigningTimedOut] = useState(false);

  // #484 — detect wallet disconnection mid-submit to avoid duplicate transactions.
  const { disconnectedMidSubmit, clearDisconnectFlag } = useWalletGuard({
    isSubmitting: loading,
    isWalletConnected,
  });

  const qty = parseFloat(data.quantity);
  const price = parseFloat(data.pricePerUnit);
  const rawAmount = !isNaN(qty) && !isNaN(price) ? qty * price : NaN;

  const total = !isNaN(rawAmount) && rawAmount > 0 ? rawAmount.toLocaleString("en-NG") : "—";

  const amountUsdc = !isNaN(rawAmount) && rawAmount > 0 ? rawAmount.toFixed(7) : "0";

  // ── Path-payment conversion preview (issues #490 + #491) ──────────────────
  const sourceAmountNgn =
    !isNaN(rawAmount) && rawAmount > 0 ? String(rawAmount) : "";
  const {
    quote,
    status: quoteStatus,
    errorMessage: quoteError,
    secondsRemaining,
    refresh: refreshQuote,
  } = usePathPaymentQuote(sourceAmountNgn, token ?? null);

  /** Block submission when the quote is stale so the user must refresh first. */
  const isQuoteStale = quoteStatus === "stale";
  // ─────────────────────────────────────────────────────────────────────────

  const isAddressValid =
    data.sellerAddress !== "" &&
    StrKey.isValidEd25519PublicKey(data.sellerAddress.trim());
  const isFormValid =
    data.commodity !== "" &&
    !isNaN(qty) && qty > 0 &&
    !isNaN(price) && price > 0 &&
    !isNaN(rawAmount) && rawAmount > 0 &&
    isAddressValid &&
    data.buyerRatio + data.sellerRatio === 100;

  /** Submission is blocked while the quote is stale — user must refresh. */
  const canSubmit = isFormValid && !isQuoteStale;

  const buyerLossBps = Math.round(data.buyerRatio * 100);
  const sellerLossBps = Math.round(data.sellerRatio * 100);

  const handleDisclaimerAccept = () => {
    setShowDisclaimer(false);
    void handleSubmit();
  };

  const handleSubmit = async () => {
    // Action de-duplication window preventing double-submit (rapid triple-click yields single intent)
    const dedupKey = `create-trade:${data.sellerAddress}:${amountUsdc}:${buyerLossBps}`;
    const dedup = shouldDedup(dedupKey);
    if (dedup.dedup || submittingRef.current) return;
    if (!isAuthenticated || !token) {
      setError("Please connect and authenticate your wallet first.");
      return;
    }

    if (!isFormValid) {
      setError("Please complete all required fields with valid values before submitting.");
      return;
    }

    if (isQuoteStale) {
      setError("The conversion quote has expired. Please refresh the quote before submitting.");
      return;
    }

    // Validate against the shared domain schema — same rules the backend
    // enforces — so we never fire a request the server will reject with a 400.
    const payload = {
      sellerAddress: data.sellerAddress.trim(),
      amountUsdc,
      buyerLossBps,
      sellerLossBps,
    };
    const parsed = createTradeInputSchema.safeParse(payload);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setError(errs._form ?? Object.values(errs)[0] ?? "Trade details are invalid.");
      return;
    }

    const correlationId = `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const idempotencyKey = generateIdempotencyKey();
    registerAction(dedupKey, correlationId, idempotencyKey);

    // Offline queue: queue idempotent action locally while offline (draft trades survive refresh)
    if (isOffline) {
      enqueue({
        type: "create-trade",
        endpoint: "/trades",
        method: "POST",
        body: payload,
        idempotencyKey,
        correlationId,
      });
      // Pending-state UX showing what will send
      addToastWithCorrelation({
        type: "info",
        title: "Queued offline",
        message: `Draft trade (${data.commodity} ${amountUsdc} cNGN) will send when reconnected.`,
        correlationId,
        duration: 6000,
      });
      // Keep draft in localStorage (TradeContext) — survives refresh/restart via TradeContext persistence
      setError(null);
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setError(null);
    setNetworkMismatch(null);
    setSigningTimedOut(false);
    // Unified toast contract: pending w/ correlation ID
    addToastWithCorrelation({ type: "info", title: "In progress", message: "Locking funds…", correlationId, duration: 0 });

    try {
      const createResponse = await api.trades.create(token, payload, { idempotencyKey, correlationId });

      setTradeId(createResponse.tradeId);

      // #481: block signing on the wrong Stellar network with an actionable state
      const networkCheck = await checkWalletNetwork(
        (freighter as { getNetworkDetails?: () => Promise<{ networkPassphrase?: string; error?: unknown }> }).getNetworkDetails,
        apiConfig.getStellarNetworkPassphrase(),
      );
      if (!networkCheck.ok && networkCheck.actual) {
        throw new NetworkMismatchError(networkCheck.expected, networkCheck.actual);
      }

      // #482: never wait forever on a stalled wallet popup
      const signResult = await signWithTimeout(() =>
        signTransaction(createResponse.unsignedXdr, {
          networkPassphrase: apiConfig.getStellarNetworkPassphrase(),
        }),
      );

      if (signResult.error !== undefined) {
        throw new Error(signResult.error.message || "Failed to sign transaction");
      }

      const signedXdr = signResult.signedTxXdr;

      const rpcUrl = apiConfig.getStellarRpcUrl();
      const submitResponse = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "sendTransaction",
          params: { transaction: signedXdr },
        }),
      });

      const submitResult = await submitResponse.json();

      if (submitResult.error) {
        throw new Error(submitResult.error.message || "Transaction submission failed");
      }

      setTxHash(submitResult.result?.hash || createResponse.tradeId);
      updateToast(correlationId, { type: "success", title: "Success", message: "Trade created — funds locked.", duration: 5000 });
      // Clear draft on success
      discardDraft();
    } catch (err) {
      let errorMessage = "Transaction failed. Please try again.";
      if (err instanceof NetworkMismatchError) {
        setNetworkMismatch({ expected: err.expected, actual: err.actual });
      } else if (err instanceof SigningTimeoutError) {
        setSigningTimedOut(true);
      }
      if (err instanceof ApiError) {
        errorMessage = err.message;
      } else if (err instanceof Error) {
        errorMessage = err.message;
      }
      setError(errorMessage);
      // Snapshot-based rollback for store/state is not needed here (no optimistic patch yet), but ensure toast reflects error with correlation
      updateToast(correlationId, { type: "error", title: "Error", message: errorMessage, duration: 6000 });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  if (txHash) {
    return (
      <div className="flex flex-col items-center gap-6 py-6 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-muted flex items-center justify-center">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <div>
          <p className="text-text-primary font-semibold text-lg">Trade Created</p>
          <p className="text-text-secondary text-sm mt-1">Funds locked in escrow vault</p>
        </div>
        <div className="w-full rounded-lg bg-bg-elevated border border-border-default px-4 py-3 text-left">
          <p className="text-xs text-text-muted mb-1">Trade ID</p>
          <p className="text-emerald font-mono text-sm break-all">{tradeId}</p>
        </div>
        <div className="w-full rounded-lg bg-bg-elevated border border-border-default px-4 py-3 text-left">
          <p className="text-xs text-text-muted mb-1">Transaction Hash</p>
          <p className="text-emerald font-mono text-sm break-all">{txHash}</p>
        </div>
        <button
          onClick={() => router.push(`/trades/${tradeId}`)}
          className="h-12 w-full flex items-center justify-center rounded-full bg-gradient-gold-cta text-text-inverse font-semibold"
        >
          View Trade Details
        </button>
        <Link
          href="/trades"
          className="text-sm text-text-secondary hover:text-text-primary"
        >
          View All Trades
        </Link>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center gap-6 py-6 text-center">
        <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center">
          <svg className="w-8 h-8 text-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <div>
          <p className="text-text-primary font-semibold text-lg">Authentication Required</p>
          <p className="text-text-secondary text-sm mt-1">
            {isWalletConnected
              ? "Sign in with your wallet to create trades."
              : "Connect your Freighter wallet to create trades."}
          </p>
        </div>
        <button
          onClick={() => isWalletConnected ? authenticate() : connectWallet()}
          disabled={loading}
          className="h-12 w-full flex items-center justify-center rounded-full bg-gradient-gold-cta text-text-inverse font-semibold disabled:opacity-50"
        >
          {isWalletConnected ? "Sign In" : "Connect Wallet"}
        </button>
        <button
          onClick={() => setStep(2)}
          className="text-sm text-text-secondary hover:text-text-primary"
        >
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-lg bg-bg-elevated border border-border-default px-4 divide-y divide-border-default">
        <ReviewRow label="Commodity" value={data.commodity} />
        <ReviewRow label="Quantity" value={`${data.quantity} ${data.unit}`} />
        <ReviewRow label="Price per unit" value={`${data.currency} ${data.pricePerUnit}`} />
        <ReviewRow label="Total Value" value={`${data.currency} ${total}`} />
        <ReviewRow label="USDC Amount" value={`${amountUsdc} cNGN`} />
        <ReviewRow label="Seller Address" value={data.sellerAddress} />
        <ReviewRow label="Loss Ratio" value={`Buyer ${data.buyerRatio}% / Seller ${data.sellerRatio}%`} />
        <ReviewRow label="Delivery Window" value={`${data.deliveryDays} days`} />
        {data.notes && <ReviewRow label="Notes" value={data.notes} />}
      </div>

      <SaveAsTemplate />

      {/* Path-payment conversion preview and stale-quote warning (#490, #491) */}
      <ConversionPreview
        sourceAmountNgn={sourceAmountNgn}
        quote={quote}
        status={quoteStatus}
        errorMessage={quoteError}
        secondsRemaining={secondsRemaining}
        onRefresh={refreshQuote}
      />

      <div className="rounded-lg bg-gold-muted border border-gold/20 px-4 py-3 text-sm text-gold">
        By submitting, you authorize a Stellar transaction to create an escrow trade,
        locking {amountUsdc} cNGN in the innov8 escrow contract.
      </div>

      {networkMismatch && (
        <div data-testid="network-mismatch">
          <WalletStateCallout
            state="wrong-network"
            expectedNetwork={networkMismatch.expected}
            busy={loading}
            onAction={() => handleSubmit()}
          />
          <p className="mt-2 text-xs text-text-muted">
            Wallet is on {networkMismatch.actual}. Switch to {networkMismatch.expected} in your wallet, then retry.
          </p>
        </div>
      )}

      {signingTimedOut && (
        <div role="alert" data-testid="signing-timeout" className="rounded-lg border border-border-raised bg-card p-4">
          <p className="text-sm font-semibold text-text-primary">Signing request timed out</p>
          <p className="text-sm text-text-secondary mt-1">
            Your wallet (Freighter or Albedo) did not respond. Close any open wallet popup, make sure it is unlocked, and try again.
            Your draft has been kept.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSubmit()}
            className="mt-3 inline-flex h-9 items-center rounded-full bg-gradient-gold-cta px-4 text-sm font-semibold text-text-inverse disabled:opacity-40"
          >
            Retry signing
          </button>
        </div>
      )}

      {error && !networkMismatch && !signingTimedOut && (
        <p role="alert" aria-live="assertive" className="text-status-danger text-sm text-center bg-status-danger/10 border border-status-danger/30 rounded-lg px-4 py-3">
          <span className="mr-2">⚠</span>{error}
        </p>
      )}
      {/* #484 — wallet disconnected mid-submit: form state is preserved, user can reconnect and retry */}
      {disconnectedMidSubmit && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm"
        >
          <p className="font-semibold text-amber-400">Wallet disconnected during submission</p>
          <p className="mt-1 text-text-secondary">
            Your wallet disconnected before the transaction was signed. No funds were moved and your
            trade details are preserved. Reconnect your wallet and try again.
          </p>
          <button
            type="button"
            onClick={() => clearDisconnectFlag()}
            className="mt-2 text-xs underline text-amber-400 hover:text-amber-300"
          >
            Dismiss
          </button>
        </div>
      )}
      {pendingCount > 0 && (
        <div className="rounded-lg bg-status-warning/10 border border-status-warning/30 px-4 py-3 flex items-center justify-between">
          <span className="text-sm text-status-warning">{pendingCount} queued action(s) will send when online</span>
          <span className="text-xs text-text-muted">Idempotency keys preserved — no duplicates</span>
        </div>
      )}

      <LegalDisclaimerModal
        isOpen={showDisclaimer}
        onAccept={handleDisclaimerAccept}
        onDecline={() => setShowDisclaimer(false)}
        lossRatio={{ buyer: data.buyerRatio * 100, seller: data.sellerRatio * 100 }}
        tradeValueCngn={amountUsdc}
      />

      <div className="flex gap-3">
        <button
          disabled={loading}
          onClick={() => setStep(2)}
          className="flex-1 h-12 rounded-full border border-border-default text-text-secondary hover:border-border-hover transition-colors disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          aria-label="Go back to Step 2: Negotiation Terms"
        >
          Back
        </button>
        <button
          disabled={loading || !canSubmit}
          onClick={() => setShowDisclaimer(true)}
          className="flex-1 h-12 rounded-full bg-gradient-gold-cta text-text-inverse font-semibold disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          title={isQuoteStale ? "Refresh the quote before submitting" : undefined}
          className="flex-1 h-12 rounded-full bg-gradient-gold-cta text-text-inverse font-semibold disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          aria-label={loading ? "Creating trade, please wait" : "Lock funds and create trade"}
        >
          {loading ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                <path d="M12 2a10 10 0 0 1 10 10" />
              </svg>
              Creating Trade...
            </>
          ) : (
            "Lock Funds & Create Trade"
          )}
        </button>
      </div>
    </div>
  );
}
