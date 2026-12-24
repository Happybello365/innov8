/**
 * Farmer profile verification checklist (#655).
 *
 * Pure validation/derivation helpers kept separate from the UI so the
 * checklist rules can be unit tested and reused by the dashboard entry point.
 */

export type VerificationFieldKey =
  | "fullName"
  | "phone"
  | "region"
  | "farmSizeHectares"
  | "cooperative"
  | "idDocument";

export interface VerificationFormValues {
  fullName: string;
  phone: string;
  region: string;
  farmSizeHectares: string;
  cooperative: string;
  idDocument: string;
}

export type VerificationErrors = Partial<Record<VerificationFieldKey, string>>;

export const EMPTY_VERIFICATION_FORM: VerificationFormValues = {
  fullName: "",
  phone: "",
  region: "",
  farmSizeHectares: "",
  cooperative: "",
  idDocument: "",
};

export const VERIFICATION_FIELDS: ReadonlyArray<{
  key: VerificationFieldKey;
  label: string;
  hint: string;
  required: boolean;
}> = [
  { key: "fullName", label: "Full name", hint: "As it appears on your ID", required: true },
  { key: "phone", label: "Phone number", hint: "Include country code, e.g. +2348012345678", required: true },
  { key: "region", label: "Region / state", hint: "Where your farm is located", required: true },
  { key: "farmSizeHectares", label: "Farm size (hectares)", hint: "Numbers only, e.g. 2.5", required: true },
  { key: "cooperative", label: "Cooperative or farmer group", hint: "Optional", required: false },
  { key: "idDocument", label: "Government ID reference", hint: "ID number or document reference", required: true },
];

const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{6,19}$/;
const HECTARES_PATTERN = /^\d+(\.\d{1,2})?$/;

export function validateVerificationField(
  key: VerificationFieldKey,
  value: string,
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    const field = VERIFICATION_FIELDS.find((f) => f.key === key);
    return field?.required ? `${field.label} is required` : undefined;
  }

  switch (key) {
    case "fullName":
      return trimmed.length < 2 ? "Enter your full name" : undefined;
    case "phone":
      return PHONE_PATTERN.test(trimmed)
        ? undefined
        : "Enter a valid phone number including country code";
    case "region":
      return trimmed.length < 2 ? "Enter your region or state" : undefined;
    case "farmSizeHectares": {
      if (!HECTARES_PATTERN.test(trimmed)) {
        return "Enter farm size in hectares (e.g. 2.5)";
      }
      const hectares = Number(trimmed);
      if (!Number.isFinite(hectares) || hectares <= 0) {
        return "Farm size must be greater than 0";
      }
      if (hectares > 100000) {
        return "Farm size looks too large — contact support";
      }
      return undefined;
    }
    case "idDocument":
      return trimmed.length < 4 ? "Enter a valid ID reference" : undefined;
    default:
      return undefined;
  }
}

export function validateVerificationForm(
  values: VerificationFormValues,
): VerificationErrors {
  const errors: VerificationErrors = {};
  for (const field of VERIFICATION_FIELDS) {
    const error = validateVerificationField(field.key, values[field.key]);
    if (error) errors[field.key] = error;
  }
  return errors;
}

export function isVerificationFormValid(values: VerificationFormValues): boolean {
  return Object.keys(validateVerificationForm(values)).length === 0;
}

export function countCompletedFields(values: VerificationFormValues): number {
  return VERIFICATION_FIELDS.filter(
    (field) => !validateVerificationField(field.key, values[field.key]),
  ).length;
}
