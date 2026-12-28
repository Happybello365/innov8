/**
 * Delivery proof capture metadata summary (issue #659).
 *
 * Pure helpers that turn a captured delivery-proof asset into the metadata
 * summary shown to the user before upload. Kept free of React Native imports so
 * the workflow can be unit-tested and reused by the capture screen.
 */

export interface DeliveryProofCapture {
  /** Local file URI returned by the camera / picker. */
  uri: string;
  /** MIME type reported by the capture source, e.g. `image/jpeg`. */
  mimeType?: string | null;
  /** Size in bytes, when the capture source reports it. */
  sizeBytes?: number | null;
  /** Capture timestamp (ms since epoch). */
  capturedAt?: number | null;
  /** Optional free-text note entered by the user. */
  note?: string | null;
  /** Optional geo coordinates attached by the capture source. */
  latitude?: number | null;
  longitude?: number | null;
}

export interface DeliveryProofMetadataSummary {
  fileName: string;
  mimeType: string;
  sizeLabel: string;
  capturedAtLabel: string;
  hasLocation: boolean;
  locationLabel: string | null;
  note: string | null;
  /** True when the capture satisfies the minimum requirements for upload. */
  isComplete: boolean;
  /** Human-readable reasons the capture cannot be uploaded yet. */
  issues: string[];
}

export const MAX_DELIVERY_PROOF_NOTE_LENGTH = 280;
export const MAX_DELIVERY_PROOF_SIZE_BYTES = 25 * 1024 * 1024;

const DEFAULT_MIME_TYPE = 'application/octet-stream';

export function fileNameFromUri(uri: string): string {
  const withoutQuery = uri.split('?')[0].split('#')[0];
  const segments = withoutQuery.split('/');
  const last = segments[segments.length - 1];
  return last && last.length > 0 ? decodeURIComponent(last) : 'delivery-proof';
}

export function formatByteSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown size';
  }
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatCapturedAt(capturedAt: number | null | undefined): string {
  if (capturedAt === null || capturedAt === undefined || !Number.isFinite(capturedAt)) {
    return 'Capture time unavailable';
  }
  const date = new Date(capturedAt);
  if (Number.isNaN(date.getTime())) return 'Capture time unavailable';
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function formatLocation(
  latitude: number | null | undefined,
  longitude: number | null | undefined
): string | null {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function normalizeNote(note: string | null | undefined): string | null {
  if (!note) return null;
  const trimmed = note.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, MAX_DELIVERY_PROOF_NOTE_LENGTH);
}

/**
 * Builds the metadata summary for a captured delivery proof. Never throws: a
 * malformed capture yields a summary with `isComplete: false` and the reasons
 * in `issues`, so the UI can show a failure state instead of losing the work.
 */
export function buildDeliveryProofSummary(
  capture: DeliveryProofCapture | null | undefined
): DeliveryProofMetadataSummary {
  const issues: string[] = [];
  const uri = capture?.uri?.trim() ?? '';

  if (uri.length === 0) {
    issues.push('No delivery proof file was captured.');
  }

  const mimeType = capture?.mimeType?.trim() || DEFAULT_MIME_TYPE;
  const sizeBytes = capture?.sizeBytes ?? null;

  if (sizeBytes !== null && Number.isFinite(sizeBytes) && sizeBytes > MAX_DELIVERY_PROOF_SIZE_BYTES) {
    issues.push('Delivery proof exceeds the 25 MB upload limit.');
  }

  const locationLabel = formatLocation(capture?.latitude, capture?.longitude);

  return {
    fileName: uri.length > 0 ? fileNameFromUri(uri) : 'delivery-proof',
    mimeType,
    sizeLabel: formatByteSize(sizeBytes),
    capturedAtLabel: formatCapturedAt(capture?.capturedAt),
    hasLocation: locationLabel !== null,
    locationLabel,
    note: normalizeNote(capture?.note),
    isComplete: issues.length === 0,
    issues,
  };
}
