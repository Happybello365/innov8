/**
 * Local persistence for in-progress procurement requests (#651).
 *
 * Mirrors the trade-draft conventions in `tradeDraft.ts`: versioned entries,
 * validated on read, expired after PROCUREMENT_DRAFT_TTL_MS, and best-effort
 * writes so private mode / quota errors never break the form.
 */
export const PROCUREMENT_DRAFT_STORAGE_KEY = "amana:draft-procurement-request";
export const PROCUREMENT_DRAFT_VERSION = 1;
export const PROCUREMENT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface ProcurementRequestDraft {
  title: string;
  commodity: string;
  quantity: string;
  unit: string;
  budget: string;
  currency: string;
  deliveryDeadline: string;
  deliveryLocation: string;
  notes: string;
}

export interface StoredProcurementDraft {
  version: number;
  savedAt: string;
  data: ProcurementRequestDraft;
}

export const EMPTY_PROCUREMENT_DRAFT: ProcurementRequestDraft = {
  title: "",
  commodity: "",
  quantity: "",
  unit: "kg",
  budget: "",
  currency: "NGN",
  deliveryDeadline: "",
  deliveryLocation: "",
  notes: "",
};

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function coerceDraft(value: unknown): ProcurementRequestDraft {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const str = (key: keyof ProcurementRequestDraft) =>
    typeof source[key] === "string" ? (source[key] as string) : EMPTY_PROCUREMENT_DRAFT[key];
  return {
    title: str("title"),
    commodity: str("commodity"),
    quantity: str("quantity"),
    unit: str("unit") || EMPTY_PROCUREMENT_DRAFT.unit,
    budget: str("budget"),
    currency: str("currency") || EMPTY_PROCUREMENT_DRAFT.currency,
    deliveryDeadline: str("deliveryDeadline"),
    deliveryLocation: str("deliveryLocation"),
    notes: str("notes"),
  };
}

/** Parse a raw stored value; returns null for anything invalid, expired or unknown-version. */
export function parseProcurementDraft(
  raw: string | null,
  now = Date.now(),
): StoredProcurementDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.data || typeof parsed.data !== "object") {
      return null;
    }
    if (parsed.version !== undefined && parsed.version !== PROCUREMENT_DRAFT_VERSION) return null;
    const savedAtMs = Date.parse(parsed.savedAt);
    if (Number.isNaN(savedAtMs) || now - savedAtMs > PROCUREMENT_DRAFT_TTL_MS) return null;
    return {
      version: PROCUREMENT_DRAFT_VERSION,
      savedAt: parsed.savedAt,
      data: coerceDraft(parsed.data),
    };
  } catch {
    return null;
  }
}

export function loadProcurementDraft(): StoredProcurementDraft | null {
  const s = storage();
  if (!s) return null;
  let raw: string | null = null;
  try {
    raw = s.getItem(PROCUREMENT_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }
  const draft = parseProcurementDraft(raw);
  if (raw && !draft) discardProcurementDraft(); // corrupt / stale → drop it safely
  return draft;
}

export function saveProcurementDraft(
  data: ProcurementRequestDraft,
): StoredProcurementDraft | null {
  const s = storage();
  if (!s) return null;
  const draft: StoredProcurementDraft = {
    version: PROCUREMENT_DRAFT_VERSION,
    savedAt: new Date().toISOString(),
    data: coerceDraft(data),
  };
  try {
    s.setItem(PROCUREMENT_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return draft;
  } catch {
    return null; // quota exceeded / private mode – autosave is best effort
  }
}

export function discardProcurementDraft(): void {
  try {
    storage()?.removeItem(PROCUREMENT_DRAFT_STORAGE_KEY);
  } catch {}
}

/** True when the draft holds at least one user-entered value. */
export function hasProcurementDraftContent(data: ProcurementRequestDraft): boolean {
  return (
    data.title.trim() !== "" ||
    data.commodity.trim() !== "" ||
    data.quantity.trim() !== "" ||
    data.budget.trim() !== "" ||
    data.deliveryDeadline.trim() !== "" ||
    data.deliveryLocation.trim() !== "" ||
    data.notes.trim() !== ""
  );
}

export type ProcurementFieldErrors = Partial<Record<keyof ProcurementRequestDraft, string>>;

/** Client-side validation for the procurement request form. */
export function validateProcurementDraft(
  data: ProcurementRequestDraft,
): ProcurementFieldErrors {
  const errors: ProcurementFieldErrors = {};
  if (!data.title.trim()) errors.title = "Request title is required.";
  if (!data.commodity.trim()) errors.commodity = "Commodity is required.";
  const quantity = Number(data.quantity);
  if (!data.quantity.trim() || Number.isNaN(quantity) || quantity <= 0) {
    errors.quantity = "Enter a quantity greater than 0.";
  }
  const budget = Number(data.budget);
  if (!data.budget.trim() || Number.isNaN(budget) || budget <= 0) {
    errors.budget = "Enter a budget greater than 0.";
  }
  if (data.deliveryDeadline) {
    const deadline = Date.parse(data.deliveryDeadline);
    if (Number.isNaN(deadline)) {
      errors.deliveryDeadline = "Enter a valid delivery deadline.";
    } else if (deadline < Date.now()) {
      errors.deliveryDeadline = "Delivery deadline must be in the future.";
    }
  }
  return errors;
}
