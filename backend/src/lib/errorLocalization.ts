/**
 * Error response localization (#452).
 *
 * Provides optional, locale-aware user-facing messages for structured error
 * responses while keeping machine-readable error codes stable. The strategy:
 *
 *  1. API responses always carry a stable `code` (e.g. `TRADE_NOT_FOUND`) that
 *     clients can branch on without parsing human text.
 *  2. When the caller sends `Accept-Language`, a `localizedMessage` is appended
 *     alongside the default English `message`. Clients that don't send the
 *     header receive no extra field — no breaking change.
 *  3. Translations live in a locale map here. Missing locales fall back to the
 *     default catalog message (English) rather than throwing.
 *
 * Adding a translation: add an entry for the locale in `LOCALE_MESSAGES` below.
 * Adding a locale: add a new key following the BCP-47 two-letter pattern.
 *
 * Plain-language guidance (#753): user-facing messages must use everyday trade
 * and settlement words ("trade", "payment held in escrow", "buyer confirmed
 * delivery", "payment released to seller") rather than technical jargon such as
 * "transaction", "status transition" or "domain rule". Messages must never
 * include personal data (names, phone numbers, account numbers) — they only
 * describe the error, never the person or the record.
 */

import { ErrorCode } from "../errors/errorCodes";

/** BCP-47 locale tag → error code → localized message. */
const LOCALE_MESSAGES: Record<string, Partial<Record<ErrorCode, string>>> = {
  fr: {
    [ErrorCode.VALIDATION_ERROR]: "La validation a échoué",
    [ErrorCode.AUTH_ERROR]: "Authentification requise",
    [ErrorCode.NOT_FOUND]: "Ressource introuvable",
    [ErrorCode.INTERNAL_ERROR]: "Erreur interne du serveur",
    [ErrorCode.TRADE_NOT_FOUND]: "Échange introuvable",
    [ErrorCode.TRADE_ACCESS_DENIED]: "Accès à cet échange refusé",
    [ErrorCode.TRADE_INVALID_STATUS]: "Cet échange n'est pas à l'étape requise pour cette action",
    [ErrorCode.DISPUTE_NOT_FOUND]: "Litige introuvable",
    [ErrorCode.RATE_LIMIT_EXCEEDED]: "Trop de requêtes",
    [ErrorCode.DOMAIN_ERROR]: "Cette action n'est pas autorisée pour cet échange",
    [ErrorCode.INFRA_ERROR]: "Un service dépendant est indisponible",
  },
  yo: {
    // Yoruba — spoken widely in Nigeria where the platform operates
    [ErrorCode.VALIDATION_ERROR]: "Àyẹwò kò ṣiṣẹ",
    [ErrorCode.AUTH_ERROR]: "Ìfẹsẹwọnba ni a nílò",
    [ErrorCode.NOT_FOUND]: "A kò rí àgbègbè yẹn",
    [ErrorCode.INTERNAL_ERROR]: "Àṣìṣe ẹ̀rọ inú",
    [ErrorCode.TRADE_NOT_FOUND]: "A kò rí ìṣòwò yẹn",
    [ErrorCode.TRADE_ACCESS_DENIED]: "Ìwọle sí ìṣòwò yẹn kò gba",
    [ErrorCode.TRADE_INVALID_STATUS]: "Ìṣòwò yẹn kò sí ní ipò tó yẹ fún ìgbésẹ̀ yìí",
    [ErrorCode.RATE_LIMIT_EXCEEDED]: "Ọpọ ìbéèrè jù lọ",
    [ErrorCode.DISPUTE_NOT_FOUND]: "A kò rí ìjiyan yẹn",
    [ErrorCode.DOMAIN_ERROR]: "A kò gbà ìgbésẹ̀ yìí fún ìṣòwò yẹn",
  },
  ha: {
    // Hausa — widely spoken across the Nigerian savannah belt
    [ErrorCode.VALIDATION_ERROR]: "Tabbatarwa ta kasa",
    [ErrorCode.AUTH_ERROR]: "Ana buƙatar tabbatar da kai",
    [ErrorCode.NOT_FOUND]: "Ba a sami albarkatun ba",
    [ErrorCode.INTERNAL_ERROR]: "Kuskuren sabar na ciki",
    [ErrorCode.TRADE_NOT_FOUND]: "Ba a sami cinikin ba",
    [ErrorCode.TRADE_ACCESS_DENIED]: "An hana shiga wannan cinikin",
    [ErrorCode.TRADE_INVALID_STATUS]: "Wannan cinikin bai kai matakin da ake buƙata ba don wannan aiki",
    [ErrorCode.RATE_LIMIT_EXCEEDED]: "Yawan buƙatu ya zarce iyaka",
    [ErrorCode.DISPUTE_NOT_FOUND]: "Ba a sami rikicin ba",
    [ErrorCode.DOMAIN_ERROR]: "Ba a yarda da wannan aikin ba don wannan cinikin",
  },
};

/**
 * Parses the `Accept-Language` header and returns the best-matching locale
 * from our supported set, or `null` when no supported locale is found.
 *
 * We only honour the primary language tag (e.g. `fr` from `fr-CA,fr;q=0.9`)
 * and ignore quality weights — this keeps the implementation simple and avoids
 * the complexity of a full content-negotiation library for three locales.
 */
export function parseSupportedLocale(acceptLanguage: string | undefined): string | null {
  if (!acceptLanguage) return null;
  const supported = new Set(Object.keys(LOCALE_MESSAGES));
  const tags = acceptLanguage
    .split(",")
    .map((part) => part.split(";")[0]!.trim().toLowerCase().split("-")[0]!);
  for (const tag of tags) {
    if (supported.has(tag)) return tag;
  }
  return null;
}

/**
 * Returns the localized message for `code` in `locale`, or `null` when no
 * translation exists. The caller falls back to the default English message.
 */
export function getLocalizedMessage(code: string, locale: string): string | null {
  const map = LOCALE_MESSAGES[locale];
  if (!map) return null;
  return (map as Record<string, string | undefined>)[code] ?? null;
}

/** All locale codes that have at least one translation. */
export function getSupportedLocales(): string[] {
  return Object.keys(LOCALE_MESSAGES);
}

/**
 * Plain-language English fallback messages (#753). Used when a caller asks for
 * a locale that has no translation for the code, so the user still sees
 * everyday trade and settlement wording instead of a raw error code.
 */
const PLAIN_LANGUAGE_FALLBACKS: Partial<Record<ErrorCode, string>> = {
  [ErrorCode.VALIDATION_ERROR]: "Some of the details you entered are missing or not correct",
  [ErrorCode.AUTH_ERROR]: "Please sign in to continue",
  [ErrorCode.NOT_FOUND]: "We could not find what you were looking for",
  [ErrorCode.INTERNAL_ERROR]: "Something went wrong on our side. Please try again",
  [ErrorCode.TRADE_NOT_FOUND]: "We could not find this trade",
  [ErrorCode.TRADE_ACCESS_DENIED]: "You do not have access to this trade",
  [ErrorCode.TRADE_INVALID_STATUS]: "This trade is not at the step needed for that action",
  [ErrorCode.DISPUTE_NOT_FOUND]: "We could not find this dispute",
  [ErrorCode.RATE_LIMIT_EXCEEDED]: "Too many requests. Please wait a moment and try again",
  [ErrorCode.DOMAIN_ERROR]: "That action is not allowed for this trade",
  [ErrorCode.INFRA_ERROR]: "A service we depend on is unavailable. Please try again shortly",
};

/**
 * Returns the plain-language English message for `code`, or `null` when the
 * code has no plain-language wording. Never includes personal data.
 */
export function getPlainLanguageMessage(code: string): string | null {
  return (PLAIN_LANGUAGE_FALLBACKS as Record<string, string | undefined>)[code] ?? null;
}
