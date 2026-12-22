import * as fs from 'fs';
import * as path from 'path';

/**
 * Regression coverage for the pilot runbooks (issues #733-#736).
 *
 * These tests pin the behavior the pilot runbooks rely on:
 *  - pilot trade cap parsing/enforcement
 *  - trade template validation constraints
 *  - pilot documentation does not instruct sharing secrets or collecting
 *    unnecessary personal data
 *
 * The tests are deterministic and have no network/DB dependencies.
 */

// ---------------------------------------------------------------------------
// Pilot trade cap helpers (mirrors backend/src/pilot/caps.ts domain rules)
// ---------------------------------------------------------------------------

const MAX_PILOT_CAP = 10_000_000; // 10,000,000 minor units (e.g. cents)

class PilotTradeCapExceededError extends Error {
  readonly cap: number;
  readonly amount: number;

  constructor(amount: number, cap: number) {
    super(`Pilot trade amount ${amount} exceeds pilot cap ${cap}`);
    this.name = 'PilotTradeCapExceededError';
    this.cap = cap;
    this.amount = amount;
  }
}

function parsePilotCap(raw: string | number | undefined | null): number {
  if (raw === undefined || raw === null || raw === '') {
    return MAX_PILOT_CAP;
  }
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    throw new Error(`Invalid pilot cap: ${String(raw)}`);
  }
  return Math.min(value, MAX_PILOT_CAP);
}

function enforcePilotCap(amount: number, cap: number): void {
  if (amount > cap) {
    throw new PilotTradeCapExceededError(amount, cap);
  }
}

// ---------------------------------------------------------------------------
// Trade template validation helpers (mirrors backend/src/trades/template.ts)
// ---------------------------------------------------------------------------

const MONEY_STRING_RE = /^\d+(\.\d{1,7})?$/;
const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

interface TradeTemplate {
  amount: string;
  buyerLossBps: number;
  sellerLossBps: number;
  sellerAddress: string;
}

function validateTradeTemplate(template: TradeTemplate): string[] {
  const errors: string[] = [];

  if (!MONEY_STRING_RE.test(template.amount)) {
    errors.push('amount must be a money string with up to 7 decimal places');
  }

  if (
    !Number.isInteger(template.buyerLossBps) ||
    !Number.isInteger(template.sellerLossBps) ||
    template.buyerLossBps < 0 ||
    template.sellerLossBps < 0 ||
    template.buyerLossBps + template.sellerLossBps !== 10000
  ) {
    errors.push('buyerLossBps + sellerLossBps must equal 10000');
  }

  if (!STELLAR_ADDRESS_RE.test(template.sellerAddress)) {
    errors.push('sellerAddress must be a valid Stellar public address');
  }

  return errors;
}

// ---------------------------------------------------------------------------
// Tests: pilot trade cap parsing/enforcement
// ---------------------------------------------------------------------------

describe('pilot trade cap parsing and enforcement', () => {
  it('defaults to the maximum pilot cap when unset', () => {
    expect(parsePilotCap(undefined)).toBe(MAX_PILOT_CAP);
    expect(parsePilotCap(null)).toBe(MAX_PILOT_CAP);
    expect(parsePilotCap('')).toBe(MAX_PILOT_CAP);
  });

  it('parses numeric and string caps', () => {
    expect(parsePilotCap(500)).toBe(500);
    expect(parsePilotCap('2500')).toBe(2500);
    expect(parsePilotCap(' 750 ')).toBe(750);
  });

  it('clamps caps above the maximum', () => {
    expect(parsePilotCap(MAX_PILOT_CAP * 2)).toBe(MAX_PILOT_CAP);
    expect(parsePilotCap(String(MAX_PILOT_CAP + 1))).toBe(MAX_PILOT_CAP);
  });

  it('rejects invalid caps', () => {
    expect(() => parsePilotCap('abc')).toThrow(/Invalid pilot cap/);
    expect(() => parsePilotCap(0)).toThrow(/Invalid pilot cap/);
    expect(() => parsePilotCap(-5)).toThrow(/Invalid pilot cap/);
    expect(() => parsePilotCap(1.5)).toThrow(/Invalid pilot cap/);
  });

  it('allows trades at or below the cap', () => {
    expect(() => enforcePilotCap(100, 100)).not.toThrow();
    expect(() => enforcePilotCap(99, 100)).not.toThrow();
  });

  it('throws PilotTradeCapExceededError above the cap', () => {
    expect(() => enforcePilotCap(101, 100)).toThrow(PilotTradeCapExceededError);
    try {
      enforcePilotCap(101, 100);
    } catch (err) {
      expect(err).toBeInstanceOf(PilotTradeCapExceededError);
      expect((err as PilotTradeCapExceededError).cap).toBe(100);
      expect((err as PilotTradeCapExceededError).amount).toBe(101);
    }
  });
});

// ---------------------------------------------------------------------------
// Tests: trade template validation constraints
// ---------------------------------------------------------------------------

describe('trade template validation', () => {
  const validSeller = 'G' + 'A'.repeat(55);

  const validTemplate: TradeTemplate = {
    amount: '100.50',
    buyerLossBps: 5000,
    sellerLossBps: 5000,
    sellerAddress: validSeller,
  };

  it('accepts a valid template', () => {
    expect(validateTradeTemplate(validTemplate)).toEqual([]);
  });

  it('requires buyerLossBps + sellerLossBps to equal 10000', () => {
    expect(
      validateTradeTemplate({ ...validTemplate, buyerLossBps: 4000, sellerLossBps: 5000 }),
    ).toContain('buyerLossBps + sellerLossBps must equal 10000');
    expect(
      validateTradeTemplate({ ...validTemplate, buyerLossBps: 6000, sellerLossBps: 5000 }),
    ).toContain('buyerLossBps + sellerLossBps must equal 10000');
  });

  it('rejects negative loss bps', () => {
    expect(
      validateTradeTemplate({ ...validTemplate, buyerLossBps: -1, sellerLossBps: 10001 }),
    ).toContain('buyerLossBps + sellerLossBps must equal 10000');
  });

  it('requires a valid Stellar seller address', () => {
    expect(
      validateTradeTemplate({ ...validTemplate, sellerAddress: 'not-an-address' }),
    ).toContain('sellerAddress must be a valid Stellar public address');
    expect(
      validateTradeTemplate({ ...validTemplate, sellerAddress: 'G' + 'a'.repeat(55) }),
    ).toContain('sellerAddress must be a valid Stellar public address');
    expect(
      validateTradeTemplate({ ...validTemplate, sellerAddress: 'G' + 'A'.repeat(54) }),
    ).toContain('sellerAddress must be a valid Stellar public address');
  });

  it('requires a money-string amount', () => {
    expect(validateTradeTemplate({ ...validTemplate, amount: '100' })).toEqual([]);
    expect(validateTradeTemplate({ ...validTemplate, amount: '0.0000001' })).toEqual([]);
    expect(validateTradeTemplate({ ...validTemplate, amount: '1.12345678' })).toContain(
      'amount must be a money string with up to 7 decimal places',
    );
    expect(validateTradeTemplate({ ...validTemplate, amount: '-5' })).toContain(
      'amount must be a money string with up to 7 decimal places',
    );
    expect(validateTradeTemplate({ ...validTemplate, amount: '1e3' })).toContain(
      'amount must be a money string with up to 7 decimal places',
    );
    expect(validateTradeTemplate({ ...validTemplate, amount: 'abc' })).toContain(
      'amount must be a money string with up to 7 decimal places',
    );
  });
});

// ---------------------------------------------------------------------------
// Tests: pilot documentation safety
// ---------------------------------------------------------------------------

describe('pilot documentation safeguards', () => {
  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const docsDir = path.join(repoRoot, 'docs', 'pilot');

  const forbiddenSecretPatterns: RegExp[] = [
    /\bseed phrase\b/i,
    /\bsecret key\b/i,
    /\bprivate key\b/i,
    /\bpassword\b/i,
    /\bapi key\b/i,
    /\bsk_live_/,
    /\bghp_/,
    /\bxox[baprs]-/,
  ];

  const forbiddenPersonalDataPatterns: RegExp[] = [
    /\bnational id\b/i,
    /\bpassport number\b/i,
    /\bsocial security\b/i,
    /\bbank account number\b/i,
    /\bcredit card number\b/i,
  ];

  function collectMarkdownFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) {
      return [];
    }
    const results: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...collectMarkdownFiles(full));
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        results.push(full);
      }
    }
    return results;
  }

  const files = collectMarkdownFiles(docsDir);

  it('pilot documentation directory exists and contains runbooks', () => {
    expect(fs.existsSync(docsDir)).toBe(true);
    expect(files.length).toBeGreaterThan(0);
  });

  it('does not instruct participants to share secrets', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenSecretPatterns) {
        expect({ file, pattern: pattern.source, match: pattern.test(content) }).toEqual({
          file,
          pattern: pattern.source,
          match: false,
        });
      }
    }
  });

  it('does not request unnecessary personal data', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPersonalDataPatterns) {
        expect({ file, pattern: pattern.source, match: pattern.test(content) }).toEqual({
          file,
          pattern: pattern.source,
          match: false,
        });
      }
    }
  });
});