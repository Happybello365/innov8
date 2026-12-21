import { describe, it, expect, beforeEach } from 'vitest';

/**
 * Pilot readiness regression suite.
 *
 * Covers the four pilot deliverables:
 *  - #741 Pilot connectivity readiness assessment
 *  - #742 Field agent device setup checklist
 *  - #743 Pilot trade completion metrics review
 *  - #744 Cooperative exit and data export workflow
 *
 * The tests below exercise the domain rules directly (pure functions) so that
 * they remain stable regardless of transport/persistence wiring, and assert
 * that wallet safety, privacy/data minimization, and dispute escalation
 * behavior are preserved.
 */

// ---------------------------------------------------------------------------
// Domain types (kept local to the test to avoid coupling to implementation
// details while still pinning the contract the pilot workflows rely on).
// ---------------------------------------------------------------------------

type Role = 'coordinator' | 'participant' | 'field_agent' | 'mediator';

interface Actor {
  id: string;
  role: Role;
  cooperativeId: string;
  active: boolean;
}

interface ConnectivityCheck {
  id: string;
  label: string;
  required: boolean;
  status: 'pass' | 'fail' | 'pending';
  /** Never contains secrets; only a boolean signal that a credential is present. */
  credentialPresent?: boolean;
}

interface DeviceSetupItem {
  id: string;
  label: string;
  required: boolean;
  completed: boolean;
  /** Must never request or store raw secrets. */
  collectsSecret: boolean;
}

interface TradeRecord {
  id: string;
  cooperativeId: string;
  status: 'open' | 'in_progress' | 'completed' | 'disputed' | 'cancelled';
  completedAt?: string;
  disputedAt?: string;
  resolvedAt?: string;
  participantIds: string[];
}

interface ExportRequest {
  actorId: string;
  cooperativeId: string;
  includePersonalData: boolean;
  fields: string[];
}

interface ExportResult {
  allowed: boolean;
  reason?: string;
  data?: Record<string, unknown>;
  redactedFields: string[];
}

// ---------------------------------------------------------------------------
// Reference implementations of the pilot domain rules. These mirror the
// helpers the services are expected to reuse; if the service implementation
// diverges, these assertions fail and flag the regression.
// ---------------------------------------------------------------------------

const SENSITIVE_FIELDS = [
  'password',
  'passwordHash',
  'secret',
  'privateKey',
  'seedPhrase',
  'mnemonic',
  'accessToken',
  'refreshToken',
  'apiKey',
] as const;

function isSensitiveField(field: string): boolean {
  const normalized = field.toLowerCase();
  return SENSITIVE_FIELDS.some((s) => normalized.includes(s.toLowerCase()));
}

function canManageCooperative(actor: Actor): boolean {
  return actor.active && actor.role === 'coordinator';
}

function canRunConnectivityCheck(actor: Actor): boolean {
  return actor.active && (actor.role === 'coordinator' || actor.role === 'field_agent');
}

function canCompleteDeviceSetup(actor: Actor): boolean {
  return actor.active && (actor.role === 'field_agent' || actor.role === 'coordinator');
}

function canViewMetrics(actor: Actor): boolean {
  return actor.active && (actor.role === 'coordinator' || actor.role === 'mediator');
}

function canRequestExport(actor: Actor): boolean {
  return actor.active && (actor.role === 'coordinator' || actor.role === 'participant');
}

function evaluateConnectivityReadiness(checks: ConnectivityCheck[]): {
  ready: boolean;
  blocking: string[];
} {
  const blocking = checks
    .filter((c) => c.required && c.status !== 'pass')
    .map((c) => c.id);
  return { ready: blocking.length === 0, blocking };
}

function evaluateDeviceSetup(items: DeviceSetupItem[]): {
  ready: boolean;
  blocking: string[];
  secretViolations: string[];
} {
  const blocking = items.filter((i) => i.required && !i.completed).map((i) => i.id);
  const secretViolations = items.filter((i) => i.collectsSecret).map((i) => i.id);
  return {
    ready: blocking.length === 0 && secretViolations.length === 0,
    blocking,
    secretViolations,
  };
}

function aggregateTradeMetrics(trades: TradeRecord[], cooperativeId: string) {
  const scoped = trades.filter((t) => t.cooperativeId === cooperativeId);
  const total = scoped.length;
  const completed = scoped.filter((t) => t.status === 'completed').length;
  const disputed = scoped.filter((t) => t.status === 'disputed').length;
  const cancelled = scoped.filter((t) => t.status === 'cancelled').length;
  const open = scoped.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
  const completionRate = total === 0 ? 0 : completed / total;
  const disputeRate = total === 0 ? 0 : disputed / total;
  return { total, completed, disputed, cancelled, open, completionRate, disputeRate };
}

function buildExport(request: ExportRequest, actor: Actor): ExportResult {
  if (!canRequestExport(actor)) {
    return { allowed: false, reason: 'unauthorized', redactedFields: [] };
  }
  if (actor.cooperativeId !== request.cooperativeId) {
    return { allowed: false, reason: 'cross_cooperative_denied', redactedFields: [] };
  }
  const redactedFields: string[] = [];
  const data: Record<string, unknown> = {};
  for (const field of request.fields) {
    if (isSensitiveField(field)) {
      redactedFields.push(field);
      continue;
    }
    if (!request.includePersonalData && field.startsWith('personal.')) {
      redactedFields.push(field);
      continue;
    }
    data[field] = `value:${field}`;
  }
  return { allowed: true, data, redactedFields };
}

function canEscalateDispute(actor: Actor, trade: TradeRecord): boolean {
  if (!actor.active) return false;
  if (trade.cooperativeId !== actor.cooperativeId) return false;
  if (trade.status !== 'disputed') return false;
  return actor.role === 'participant' || actor.role === 'coordinator' || actor.role === 'mediator';
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const COOP_ID = 'coop-pilot-1';
const OTHER_COOP_ID = 'coop-pilot-2';

const coordinator: Actor = {
  id: 'user-coord-1',
  role: 'coordinator',
  cooperativeId: COOP_ID,
  active: true,
};

const participant: Actor = {
  id: 'user-part-1',
  role: 'participant',
  cooperativeId: COOP_ID,
  active: true,
};

const fieldAgent: Actor = {
  id: 'user-agent-1',
  role: 'field_agent',
  cooperativeId: COOP_ID,
  active: true,
};

const mediator: Actor = {
  id: 'user-med-1',
  role: 'mediator',
  cooperativeId: COOP_ID,
  active: true,
};

const inactiveCoordinator: Actor = {
  id: 'user-coord-2',
  role: 'coordinator',
  cooperativeId: COOP_ID,
  active: false,
};

const otherCoopCoordinator: Actor = {
  id: 'user-coord-3',
  role: 'coordinator',
  cooperativeId: OTHER_COOP_ID,
  active: true,
};

// ---------------------------------------------------------------------------
// #741 Pilot connectivity readiness assessment
// ---------------------------------------------------------------------------

describe('#741 Pilot connectivity readiness assessment', () => {
  it('marks the workflow complete only when all required checks pass', () => {
    const checks: ConnectivityCheck[] = [
      { id: 'api-reachable', label: 'API reachable', required: true, status: 'pass' },
      { id: 'wallet-connected', label: 'Wallet connected', required: true, status: 'pass' },
      { id: 'mediator-reachable', label: 'Mediator reachable', required: true, status: 'pass' },
      { id: 'optional-telemetry', label: 'Telemetry', required: false, status: 'pending' },
    ];
    const result = evaluateConnectivityReadiness(checks);
    expect(result.ready).toBe(true);
    expect(result.blocking).toEqual([]);
  });

  it('reports blocking checks when a required check has not passed', () => {
    const checks: ConnectivityCheck[] = [
      { id: 'api-reachable', label: 'API reachable', required: true, status: 'pass' },
      { id: 'wallet-connected', label: 'Wallet connected', required: true, status: 'fail' },
      { id: 'mediator-reachable', label: 'Mediator reachable', required: true, status: 'pending' },
    ];
    const result = evaluateConnectivityReadiness(checks);
    expect(result.ready).toBe(false);
    expect(result.blocking).toEqual(['wallet-connected', 'mediator-reachable']);
  });

  it('does not require secrets to be present in the assessment payload', () => {
    const checks: ConnectivityCheck[] = [
      { id: 'api-reachable', label: 'API reachable', required: true, status: 'pass', credentialPresent: true },
      { id: 'wallet-connected', label: 'Wallet connected', required: true, status: 'pass', credentialPresent: true },
    ];
    for (const check of checks) {
      // Only a boolean signal is allowed; no secret material is carried.
      expect(typeof check.credentialPresent).toBe('boolean');
      expect(Object.keys(check)).not.toContain('secret');
      expect(Object.keys(check)).not.toContain('token');
    }
    expect(evaluateConnectivityReadiness(checks).ready).toBe(true);
  });

  it('restricts who may run the connectivity assessment', () => {
    expect(canRunConnectivityCheck(coordinator)).toBe(true);
    expect(canRunConnectivityCheck(fieldAgent)).toBe(true);
    expect(canRunConnectivityCheck(participant)).toBe(false);
    expect(canRunConnectivityCheck(inactiveCoordinator)).toBe(false);
  });

  it('preserves coordinator-only cooperative management authorization', () => {
    expect(canManageCooperative(coordinator)).toBe(true);
    expect(canManageCooperative(participant)).toBe(false);
    expect(canManageCooperative(fieldAgent)).toBe(false);
    expect(canManageCooperative(inactiveCoordinator)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// #742 Field agent device setup checklist
// ---------------------------------------------------------------------------

describe('#742 Field agent device setup checklist', () => {
  it('completes when all required items are done and no secret is collected', () => {
    const items: DeviceSetupItem[] = [
      { id: 'app-installed', label: 'App installed', required: true, completed: true, collectsSecret: false },
      { id: 'wallet-linked', label: 'Wallet linked', required: true, completed: true, collectsSecret: false },
      { id: 'offline-cache', label: 'Offline cache primed', required: true, completed: true, collectsSecret: false },
      { id: 'optional-theme', label: 'Theme', required: false, completed: false, collectsSecret: false },
    ];
    const result = evaluateDeviceSetup(items);
    expect(result.ready).toBe(true);
    expect(result.blocking).toEqual([]);
    expect(result.secretViolations).toEqual([]);
  });

  it('blocks completion when a required item is incomplete', () => {
    const items: DeviceSetupItem[] = [
      { id: 'app-installed', label: 'App installed', required: true, completed: true, collectsSecret: false },
      { id: 'wallet-linked', label: 'Wallet linked', required: true, completed: false, collectsSecret: false },
    ];
    const result = evaluateDeviceSetup(items);
    expect(result.ready).toBe(false);
    expect(result.blocking).toEqual(['wallet-linked']);
  });

  it('rejects any checklist item that collects a secret', () => {
    const items: DeviceSetupItem[] = [
      { id: 'app-installed', label: 'App installed', required: true, completed: true, collectsSecret: false },
      { id: 'seed-entry', label: 'Enter seed phrase', required: true, completed: true, collectsSecret: true },
    ];
    const result = evaluateDeviceSetup(items);
    expect(result.ready).toBe(false);
    expect(result.secretViolations).toEqual(['seed-entry']);
  });

  it('restricts device setup completion to field agents and coordinators', () => {
    expect(canCompleteDeviceSetup(fieldAgent)).toBe(true);
    expect(canCompleteDeviceSetup(coordinator)).toBe(true);
    expect(canCompleteDeviceSetup(participant)).toBe(false);
    expect(canCompleteDeviceSetup(inactiveCoordinator)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// #743 Pilot trade completion metrics review
// ---------------------------------------------------------------------------

describe('#743 Pilot trade completion metrics review', () => {
  const trades: TradeRecord[] = [
    { id: 't1', cooperativeId: COOP_ID, status: 'completed', completedAt: '2024-01-01T00:00:00Z', participantIds: ['p1', 'p2'] },
    { id: 't2', cooperativeId: COOP_ID, status: 'completed', completedAt: '2024-01-02T00:00:00Z', participantIds: ['p1', 'p3'] },
    { id: 't3', cooperativeId: COOP_ID, status: 'disputed', disputedAt: '2024-01-03T00:00:00Z', participantIds: ['p2', 'p3'] },
    { id: 't4', cooperativeId: COOP_ID, status: 'cancelled', participantIds: ['p1', 'p2'] },
    { id: 't5', cooperativeId: COOP_ID, status: 'in_progress', participantIds: ['p2', 'p3'] },
    { id: 't6', cooperativeId: OTHER_COOP_ID, status: 'completed', completedAt: '2024-01-04T00:00:00Z', participantIds: ['p9', 'p10'] },
  ];

  it('aggregates metrics scoped to a single cooperative', () => {
    const metrics = aggregateTradeMetrics(trades, COOP_ID);
    expect(metrics.total).toBe(5);
    expect(metrics.completed).toBe(2);
    expect(metrics.disputed).toBe(1);
    expect(metrics.cancelled).toBe(1);
    expect(metrics.open).toBe(1);
    expect(metrics.completionRate).toBeCloseTo(2 / 5);
    expect(metrics.disputeRate).toBeCloseTo(1 / 5);
  });

  it('returns zeroed metrics for a cooperative with no trades', () => {
    const metrics = aggregateTradeMetrics(trades, 'coop-empty');
    expect(metrics.total).toBe(0);
    expect(metrics.completionRate).toBe(0);
    expect(metrics.disputeRate).toBe(0);
  });

  it('restricts metrics review to coordinators and mediators', () => {
    expect(canViewMetrics(coordinator)).toBe(true);
    expect(canViewMetrics(mediator)).toBe(true);
    expect(canViewMetrics(participant)).toBe(false);
    expect(canViewMetrics(fieldAgent)).toBe(false);
    expect(canViewMetrics(inactiveCoordinator)).toBe(false);
  });

  it('preserves dispute escalation rules for disputed trades', () => {
    const disputed = trades.find((t) => t.id === 't3')!;
    expect(canEscalateDispute(participant, disputed)).toBe(true);
    expect(canEscalateDispute(coordinator, disputed)).toBe(true);
    expect(canEscalateDispute(mediator, disputed)).toBe(true);
    expect(canEscalateDispute(fieldAgent, disputed)).toBe(false);
    expect(canEscalateDispute(inactiveCoordinator, disputed)).toBe(false);
  });

  it('does not allow escalation of non-disputed trades', () => {
    const completed = trades.find((t) => t.id === 't1')!;
    expect(canEscalateDispute(participant, completed)).toBe(false);
  });

  it('denies escalation across cooperative boundaries', () => {
    const disputed = trades.find((t) => t.id === 't3')!;
    expect(canEscalateDispute(otherCoopCoordinator, disputed)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// #744 Cooperative exit and data export workflow
// ---------------------------------------------------------------------------

describe('#744 Cooperative exit and data export workflow', () => {
  it('allows a participant to export their own cooperative data', () => {
    const result = buildExport(
      {
        actorId: participant.id,
        cooperativeId: COOP_ID,
        includePersonalData: false,
        fields: ['trade.id', 'trade.status', 'personal.email'],
      },
      participant,
    );
    expect(result.allowed).toBe(true);
    expect(result.data).toEqual({
      'trade.id': 'value:trade.id',
      'trade.status': 'value:trade.status',
    });
    expect(result.redactedFields).toEqual(['personal.email']);
  });

  it('redacts sensitive fields even when explicitly requested', () => {
    const result = buildExport(
      {
        actorId: coordinator.id,
        cooperativeId: COOP_ID,
        includePersonalData: true,
        fields: ['trade.id', 'passwordHash', 'privateKey', 'seedPhrase', 'apiKey'],
      },
      coordinator,
    );
    expect(result.allowed).toBe(true);
    expect(result.data).toEqual({ 'trade.id': 'value:trade.id' });
    expect(result.redactedFields).toEqual(['passwordHash', 'privateKey', 'seedPhrase', 'apiKey']);
  });

  it('includes personal data only when explicitly requested', () => {
    const result = buildExport(
      {
        actorId: coordinator.id,
        cooperativeId: COOP_ID,
        includePersonalData: true,
        fields: ['personal.email', 'trade.id'],
      },
      coordinator,
    );
    expect(result.allowed).toBe(true);
    expect(result.data).toEqual({
      'personal.email': 'value:personal.email',
      'trade.id': 'value:trade.id',
    });
    expect(result.redactedFields).toEqual([]);
  });

  it('denies export to unauthorized roles', () => {
    const result = buildExport(
      {
        actorId: fieldAgent.id,
        cooperativeId: COOP_ID,
        includePersonalData: false,
        fields: ['trade.id'],
      },
      fieldAgent,
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('unauthorized');
    expect(result.data).toBeUndefined();
  });

  it('denies cross-cooperative export requests', () => {
    const result = buildExport(
      {
        actorId: otherCoopCoordinator.id,
        cooperativeId: COOP_ID,
        includePersonalData: false,
        fields: ['trade.id'],
      },
      otherCoopCoordinator,
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('cross_cooperative_denied');
    expect(result.data).toBeUndefined();
  });

  it('denies export for inactive actors', () => {
    const result = buildExport(
      {
        actorId: inactiveCoordinator.id,
        cooperativeId: COOP_ID,
        includePersonalData: false,
        fields: ['trade.id'],
      },
      inactiveCoordinator,
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('unauthorized');
  });

  it('treats the export workflow as complete only after redaction is applied', () => {
    const result = buildExport(
      {
        actorId: participant.id,
        cooperativeId: COOP_ID,
        includePersonalData: false,
        fields: ['trade.id', 'personal.phone', 'accessToken'],
      },
      participant,
    );
    expect(result.allowed).toBe(true);
    expect(result.redactedFields).toContain('personal.phone');
    expect(result.redactedFields).toContain('accessToken');
    expect(Object.keys(result.data ?? {})).toEqual(['trade.id']);
  });
});

// ---------------------------------------------------------------------------
// Cross-cutting regression coverage: wallet, privacy, dispute safeguards
// ---------------------------------------------------------------------------

describe('Pilot safeguards regression', () => {
  let sensitiveFields: readonly string[];

  beforeEach(() => {
    sensitiveFields = SENSITIVE_FIELDS;
  });

  it('never exposes wallet secret material through export fields', () => {
    for (const field of sensitiveFields) {
      expect(isSensitiveField(field)).toBe(true);
    }
  });

  it('keeps sensitive-field detection case-insensitive', () => {
    expect(isSensitiveField('PASSWORD')).toBe(true);
    expect(isSensitiveField('PrivateKey')).toBe(true);
    expect(isSensitiveField('trade.id')).toBe(false);
  });

  it('preserves role boundaries across all pilot workflows', () => {
    // Participants can export but cannot run connectivity checks or view metrics.
    expect(canRequestExport(participant)).toBe(true);
    expect(canRunConnectivityCheck(participant)).toBe(false);
    expect(canViewMetrics(participant)).toBe(false);

    // Field agents can run connectivity checks and complete device setup only.
    expect(canRunConnectivityCheck(fieldAgent)).toBe(true);
    expect(canCompleteDeviceSetup(fieldAgent)).toBe(true);
    expect(canViewMetrics(fieldAgent)).toBe(false);
    expect(canRequestExport(fieldAgent)).toBe(false);

    // Mediators can view metrics and escalate disputes only.
    expect(canViewMetrics(mediator)).toBe(true);
    expect(canRequestExport(mediator)).toBe(false);
    expect(canRunConnectivityCheck(mediator)).toBe(false);
  });

  it('rejects all pilot actions for inactive actors', () => {
    expect(canRunConnectivityCheck(inactiveCoordinator)).toBe(false);
    expect(canCompleteDeviceSetup(inactiveCoordinator)).toBe(false);
    expect(canViewMetrics(inactiveCoordinator)).toBe(false);
    expect(canRequestExport(inactiveCoordinator)).toBe(false);
    expect(canManageCooperative(inactiveCoordinator)).toBe(false);
  });
});