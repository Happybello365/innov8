/**
 * #670 — Trade scan by QR code.
 *
 * Parses a scanned QR payload into a trade id. Accepted shapes:
 *   - `amana://trade/<tradeId>`
 *   - `https://<host>/trades/<tradeId>`
 *   - a bare trade id (alphanumeric, `-` and `_`, 6..64 chars)
 *
 * Anything else is rejected so the scan screen can show a clear failure state
 * instead of firing a bogus lookup at the backend.
 */
const TRADE_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export type QrTradeParseResult =
  | { ok: true; tradeId: string }
  | { ok: false; reason: 'empty' | 'invalid' };

export function parseTradeQrCode(raw: string | null | undefined): QrTradeParseResult {
  const value = (raw ?? '').trim();
  if (!value) return { ok: false, reason: 'empty' };

  // amana://trade/<id>
  const schemeMatch = /^amana:\/\/trade\/([^/?#]+)/i.exec(value);
  if (schemeMatch) {
    const id = decodeURIComponent(schemeMatch[1]);
    return TRADE_ID_RE.test(id) ? { ok: true, tradeId: id } : { ok: false, reason: 'invalid' };
  }

  // https://host/trades/<id>
  const urlMatch = /^https?:\/\/[^/]+\/trades?\/([^/?#]+)/i.exec(value);
  if (urlMatch) {
    const id = decodeURIComponent(urlMatch[1]);
    return TRADE_ID_RE.test(id) ? { ok: true, tradeId: id } : { ok: false, reason: 'invalid' };
  }

  return TRADE_ID_RE.test(value)
    ? { ok: true, tradeId: value }
    : { ok: false, reason: 'invalid' };
}
