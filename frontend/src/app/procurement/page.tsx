"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/lib/api";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/ui/SkeletonList";

export interface ProcurementRequest {
  id: string;
  assetCode: string;
  amount: string;
  maxPrice: string;
  notes?: string;
  status: string;
  createdAt: string;
}

export interface ProcurementFormValues {
  assetCode: string;
  amount: string;
  maxPrice: string;
  notes: string;
}

export type ProcurementErrors = Partial<Record<keyof ProcurementFormValues, string>>;

const ASSET_CODE_PATTERN = /^[A-Z0-9]{2,12}$/;

export const EMPTY_PROCUREMENT_FORM: ProcurementFormValues = {
  assetCode: "",
  amount: "",
  maxPrice: "",
  notes: "",
};

/**
 * Domain validation for a buyer procurement request.
 * Amount and max price must be positive decimal numbers; asset codes are
 * upper-case alphanumeric symbols (2-12 chars), matching the trade asset rules.
 */
export function validateProcurementForm(values: ProcurementFormValues): ProcurementErrors {
  const errors: ProcurementErrors = {};

  const assetCode = values.assetCode.trim().toUpperCase();
  if (!assetCode) {
    errors.assetCode = "Asset code is required.";
  } else if (!ASSET_CODE_PATTERN.test(assetCode)) {
    errors.assetCode = "Asset code must be 2-12 upper-case letters or digits.";
  }

  const amount = Number(values.amount);
  if (!values.amount.trim()) {
    errors.amount = "Amount is required.";
  } else if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = "Amount must be a number greater than 0.";
  }

  const maxPrice = Number(values.maxPrice);
  if (!values.maxPrice.trim()) {
    errors.maxPrice = "Maximum price is required.";
  } else if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
    errors.maxPrice = "Maximum price must be a number greater than 0.";
  }

  if (values.notes.length > 500) {
    errors.notes = "Notes must be 500 characters or fewer.";
  }

  return errors;
}

export default function ProcurementRequestPage() {
  const { token, isAuthenticated } = useAuth();
  const formId = useId();

  const [values, setValues] = useState<ProcurementFormValues>(EMPTY_PROCUREMENT_FORM);
  const [errors, setErrors] = useState<ProcurementErrors>({});
  const [requests, setRequests] = useState<ProcurementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const data = await api.procurement.list(token);
      setRequests(data.items ?? []);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "Failed to load procurement requests",
      );
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleChange = (field: keyof ProcurementFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setSuccessMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);

    const nextErrors = validateProcurementForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    if (!token) {
      setSubmitError("Connect your wallet to submit a procurement request.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.procurement.create(token, {
        assetCode: values.assetCode.trim().toUpperCase(),
        amount: values.amount.trim(),
        maxPrice: values.maxPrice.trim(),
        notes: values.notes.trim() || undefined,
      });
      setRequests((prev) => [created, ...prev]);
      setValues(EMPTY_PROCUREMENT_FORM);
      setSuccessMessage("Procurement request submitted.");
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Failed to submit procurement request",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold text-text-primary">Buyer procurement request</h1>
        <p className="text-text-secondary max-w-md">
          Connect your wallet to request procurement and track your open requests.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-text-primary">Buyer procurement request</h1>
        <p className="text-text-secondary">
          Tell us what you need to buy and the highest price you will pay.
        </p>
      </header>

      <form
        aria-labelledby={`${formId}-title`}
        onSubmit={handleSubmit}
        noValidate
        className="rounded-xl border border-border-default bg-bg-card p-5 space-y-4"
      >
        <h2 id={`${formId}-title`} className="text-lg font-semibold text-text-primary">
          New request
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor={`${formId}-asset`} className="block text-sm text-text-secondary">
              Asset code
            </label>
            <input
              id={`${formId}-asset`}
              name="assetCode"
              value={values.assetCode}
              onChange={(e) => handleChange("assetCode", e.target.value)}
              aria-invalid={Boolean(errors.assetCode)}
              aria-describedby={errors.assetCode ? `${formId}-asset-error` : undefined}
              className="w-full rounded-lg border border-border-default bg-bg-elevated px-3 py-2 text-text-primary"
              placeholder="XLM"
            />
            {errors.assetCode && (
              <p id={`${formId}-asset-error`} role="alert" className="text-sm text-status-danger">
                {errors.assetCode}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-amount`} className="block text-sm text-text-secondary">
              Amount
            </label>
            <input
              id={`${formId}-amount`}
              name="amount"
              inputMode="decimal"
              value={values.amount}
              onChange={(e) => handleChange("amount", e.target.value)}
              aria-invalid={Boolean(errors.amount)}
              aria-describedby={errors.amount ? `${formId}-amount-error` : undefined}
              className="w-full rounded-lg border border-border-default bg-bg-elevated px-3 py-2 text-text-primary"
              placeholder="100"
            />
            {errors.amount && (
              <p id={`${formId}-amount-error`} role="alert" className="text-sm text-status-danger">
                {errors.amount}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-max-price`} className="block text-sm text-text-secondary">
              Maximum price
            </label>
            <input
              id={`${formId}-max-price`}
              name="maxPrice"
              inputMode="decimal"
              value={values.maxPrice}
              onChange={(e) => handleChange("maxPrice", e.target.value)}
              aria-invalid={Boolean(errors.maxPrice)}
              aria-describedby={errors.maxPrice ? `${formId}-max-price-error` : undefined}
              className="w-full rounded-lg border border-border-default bg-bg-elevated px-3 py-2 text-text-primary"
              placeholder="1.25"
            />
            {errors.maxPrice && (
              <p id={`${formId}-max-price-error`} role="alert" className="text-sm text-status-danger">
                {errors.maxPrice}
              </p>
            )}
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label htmlFor={`${formId}-notes`} className="block text-sm text-text-secondary">
              Notes (optional)
            </label>
            <textarea
              id={`${formId}-notes`}
              name="notes"
              rows={3}
              value={values.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? `${formId}-notes-error` : undefined}
              className="w-full rounded-lg border border-border-default bg-bg-elevated px-3 py-2 text-text-primary"
            />
            {errors.notes && (
              <p id={`${formId}-notes-error`} role="alert" className="text-sm text-status-danger">
                {errors.notes}
              </p>
            )}
          </div>
        </div>

        {submitError && (
          <p role="alert" className="text-sm text-status-danger">
            {submitError}
          </p>
        )}
        {successMessage && (
          <p role="status" className="text-sm text-status-success">
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-gold px-4 py-2 font-semibold text-bg-base disabled:opacity-60"
        >
          {submitting ? "Submitting…" : "Submit request"}
        </button>
      </form>

      <section aria-labelledby={`${formId}-list-title`} className="space-y-3">
        <h2 id={`${formId}-list-title`} className="text-lg font-semibold text-text-primary">
          Your requests
        </h2>

        {loading && <SkeletonList rows={3} />}

        {!loading && loadError && (
          <div className="rounded-lg border border-status-danger/40 bg-status-danger/10 p-4 text-center space-y-3">
            <p className="text-status-danger">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadRequests()}
              className="rounded-lg border border-border-default px-3 py-1 text-sm text-text-primary"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !loadError && requests.length === 0 && (
          <EmptyState
            title="No procurement requests yet"
            description="Submit your first request above to start sourcing an asset."
          />
        )}

        {!loading && !loadError && requests.length > 0 && (
          <ul className="space-y-2">
            {requests.map((request) => (
              <li
                key={request.id}
                className="rounded-lg border border-border-default bg-bg-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <span className="text-text-primary">
                  {request.amount} {request.assetCode} @ max {request.maxPrice}
                </span>
                <span className="text-sm text-text-secondary">{request.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-text-secondary">
        <Link href="/dashboard" className="underline">
          Back to dashboard
        </Link>
      </p>
    </div>
  );
}
