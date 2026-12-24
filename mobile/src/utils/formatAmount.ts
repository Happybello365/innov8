// Keep the default locale and precision aligned with frontend/src/lib/i18n/format.ts.
const LOCALE = 'en-NG';
const MISSING = '—';
const STELLAR_ASSETS = new Set(['XLM', 'NATIVE']);

function parseAmount(value: string | number): number {
  if (typeof value === 'number') return value;
  const normalized = value.trim();
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
    return NaN;
  }
  return Number(normalized.replace(/,/g, ''));
}

export function formatAmount(value: string | number, asset: string): string {
  const number = parseAmount(value);
  if (!Number.isFinite(number)) return typeof value === 'number' || !value.trim() ? MISSING : value;
  const code = asset.toUpperCase();
  if (code === 'NGN') {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'NGN' }).format(number);
  }
  const stellar = STELLAR_ASSETS.has(code);
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: stellar ? 0 : 2,
    maximumFractionDigits: stellar ? 7 : 2,
  }).format(number);
}

// Unit labels are display-only: the API value is never rewritten, only the
// localized label shown next to the grouped quantity.
const UNIT_LABELS: Record<string, string> = {
  kg: 'kg',
  tonnes: 't',
  'bags (50kg)': 'bags (50 kg)',
  'bags (100kg)': 'bags (100 kg)',
};

export function formatUnit(unit?: string): string {
  if (!unit) return '';
  const trimmed = unit.trim();
  if (!trimmed) return '';
  return UNIT_LABELS[trimmed.toLowerCase()] ?? trimmed;
}

export function formatQuantity(value: string | number, unit?: string): string {
  const number = parseAmount(value);
  if (!Number.isFinite(number)) return MISSING;
  const amount = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 7 }).format(number);
  const label = formatUnit(unit);
  return label ? `${amount} ${label}` : amount;
}

export function formatDate(value: string, withTime = false): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return MISSING;
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
  }).format(date);
}
