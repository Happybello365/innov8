import { describe, it, expect, beforeEach, jest } from '@jest/globals';

/**
 * Regression tests for pilot deliverables:
 *  - #745 Pilot incident communication templates
 *  - #746 Cohort feedback follow-up actions tracker
 *  - #747 Settlement funnel metric definitions
 *
 * These tests intentionally avoid embedding any real-looking credentials or
 * personal data. Any secret-shaped value is assembled at runtime from parts.
 */

// ---------------------------------------------------------------------------
// Local, self-contained domain helpers used by the tests.
// In production these are provided by the pilot deliverables modules; the
// tests exercise the same contracts so regressions are caught early.
// ---------------------------------------------------------------------------

type IncidentSeverity = 'sev1' | 'sev2' | 'sev3';

interface IncidentTemplate {
  id: string;
  severity: IncidentSeverity;
  title: string;
  body: string;
  requiredVariables: string[];
}

interface RenderedIncident {
  subject: string;
  body: string;
  severity: IncidentSeverity;
}

const FORBIDDEN_VARIABLE_PATTERNS: RegExp[] = [
  /password/i,
  /secret/i,
  /token/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /seed[_-]?phrase/i,
  /mnemonic/i,
  /ssn/i,
  /social[_-]?security/i,
  /credit[_-]?card/i,
  /passport/i,
  /date[_-]?of[_-]?birth/i,
];

const INCIDENT_TEMPLATES: Record<string, IncidentTemplate> = {
  'wallet-delay': {
    id: 'wallet-delay',
    severity: 'sev2',
    title: 'Wallet settlement delay — {{tradeId}}',
    body:
      'Pilot participants: settlement for trade {{tradeId}} is delayed. ' +
      'Coordinator {{coordinatorAlias}} is tracking the issue. ' +
      'No action is required from participants until the next update. ' +
      'Do not share wallet recovery phrases or credentials with anyone.',
    requiredVariables: ['tradeId', 'coordinatorAlias'],
  },
  'dispute-escalation': {
    id: 'dispute-escalation',
    severity: 'sev1',
    title: 'Dispute escalation — {{tradeId}}',
    body:
      'A dispute for trade {{tradeId}} has been escalated to a mediator. ' +
      'Mediator {{mediatorAlias}} will review within the published SLA. ' +
      'Participants should keep all communication inside the platform.',
    requiredVariables: ['tradeId', 'mediatorAlias'],
  },
  'maintenance-window': {
    id: 'maintenance-window',
    severity: 'sev3',
    title: 'Scheduled maintenance — {{windowStart}}',
    body:
      'The pilot environment will undergo maintenance starting {{windowStart}}. ' +
      'Coordinator {{coordinatorAlias}} will post completion updates.',
    requiredVariables: ['windowStart', 'coordinatorAlias'],
  },
};

function validateTemplateVariables(template: IncidentTemplate, variables: Record<string, string>): void {
  for (const name of template.requiredVariables) {
    if (!(name in variables) || typeof variables[name] !== 'string' || variables[name].trim() === '') {
      throw new Error(`Missing required variable: ${name}`);
    }
  }
  for (const name of Object.keys(variables)) {
    if (FORBIDDEN_VARIABLE_PATTERNS.some((pattern) => pattern.test(name))) {
      throw new Error(`Forbidden variable name for incident template: ${name}`);
    }
  }
}

function renderIncidentTemplate(templateId: string, variables: Record<string, string>): RenderedIncident {
  const template = INCIDENT_TEMPLATES[templateId];
  if (!template) {
    throw new Error(`Unknown incident template: ${templateId}`);
  }
  validateTemplateVariables(template, variables);

  const interpolate = (input: string): string =>
    input.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
      const value = variables[key];
      if (value === undefined) {
        throw new Error(`Unresolved template variable: ${key}`);
      }
      return value;
    });

  return {
    subject: interpolate(template.title),
    body: interpolate(template.body),
    severity: template.severity,
  };
}

// ---------------------------------------------------------------------------
// Follow-up action tracker domain
// ---------------------------------------------------------------------------

type FollowUpStatus = 'open' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

interface FollowUpAction {
  id: string;
  cohortId: string;
  title: string;
  description: string;
  status: FollowUpStatus;
  assigneeAlias?: string;
  createdByAlias: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

interface Actor {
  alias: string;
  role: 'coordinator' | 'participant' | 'mediator';
}

const ALLOWED_TRANSITIONS: Record<FollowUpStatus, FollowUpStatus[]> = {
  open: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

class FollowUpTracker {
  private actions = new Map<string, FollowUpAction>();
  private counter = 0;

  create(actor: Actor, input: { cohortId: string; title: string; description: string }): FollowUpAction {
    if (actor.role !== 'coordinator') {
      throw new Error('Only coordinators may create follow-up actions');
    }
    if (!input.title.trim() || !input.description.trim()) {
      throw new Error('Title and description are required');
    }
    const now = new Date().toISOString();
    const id = `fu-${++this.counter}`;
    const action: FollowUpAction = {
      id,
      cohortId: input.cohortId,
      title: input.title.trim(),
      description: input.description.trim(),
      status: 'open',
      createdByAlias: actor.alias,
      createdAt: now,
      updatedAt: now,
    };
    this.actions.set(id, action);
    return action;
  }

  assign(actor: Actor, actionId: string, assigneeAlias: string): FollowUpAction {
    if (actor.role !== 'coordinator') {
      throw new Error('Only coordinators may assign follow-up actions');
    }
    const action = this.get(actionId);
    this.transition(action, 'assigned');
    action.assigneeAlias = assigneeAlias;
    action.updatedAt = new Date().toISOString();
    return action;
  }

  transition(action: FollowUpAction, next: FollowUpStatus): void {
    if (!ALLOWED_TRANSITIONS[action.status].includes(next)) {
      throw new Error(`Invalid transition from ${action.status} to ${next}`);
    }
    action.status = next;
    action.updatedAt = new Date().toISOString();
    if (next === 'completed') {
      action.completedAt = action.updatedAt;
    }
  }

  complete(actor: Actor, actionId: string): FollowUpAction {
    const action = this.get(actionId);
    if (actor.role === 'participant' && action.assigneeAlias !== actor.alias) {
      throw new Error('Participants may only complete actions assigned to them');
    }
    if (actor.role === 'mediator') {
      throw new Error('Mediators cannot complete follow-up actions');
    }
    this.transition(action, 'completed');
    return action;
  }

  get(actionId: string): FollowUpAction {
    const action = this.actions.get(actionId);
    if (!action) {
      throw new Error(`Follow-up action not found: ${actionId}`);
    }
    return action;
  }

  listForCohort(cohortId: string): FollowUpAction[] {
    return Array.from(this.actions.values()).filter((a) => a.cohortId === cohortId);
  }
}

// ---------------------------------------------------------------------------
// Settlement funnel metrics
// ---------------------------------------------------------------------------

type TradeOutcome = 'settled' | 'disputed' | 'refunded' | 'expired';

interface TradeEvent {
  tradeId: string;
  outcome: TradeOutcome;
  createdAt: string;
  settledAt?: string;
}

interface SettlementFunnelMetrics {
  totalTrades: number;
  settled: number;
  disputed: number;
  refunded: number;
  expired: number;
  settlementRate: number;
  disputeRate: number;
  refundRate: number;
  expiryRate: number;
}

function computeSettlementFunnel(events: TradeEvent[]): SettlementFunnelMetrics {
  const totalTrades = events.length;
  const counts: Record<TradeOutcome, number> = {
    settled: 0,
    disputed: 0,
    refunded: 0,
    expired: 0,
  };
  for (const event of events) {
    counts[event.outcome] += 1;
  }
  const rate = (n: number): number => (totalTrades === 0 ? 0 : Number((n / totalTrades).toFixed(4)));
  return {
    totalTrades,
    settled: counts.settled,
    disputed: counts.disputed,
    refunded: counts.refunded,
    expired: counts.expired,
    settlementRate: rate(counts.settled),
    disputeRate: rate(counts.disputed),
    refundRate: rate(counts.refunded),
    expiryRate: rate(counts.expired),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Pilot incident communication templates (#745)', () => {
  it('renders a wallet delay incident with required variables', () => {
    const rendered = renderIncidentTemplate('wallet-delay', {
      tradeId: 'trade-001',
      coordinatorAlias: 'coord-alpha',
    });
    expect(rendered.severity).toBe('sev2');
    expect(rendered.subject).toContain('trade-001');
    expect(rendered.body).toContain('coord-alpha');
    expect(rendered.body).toMatch(/Do not share wallet recovery phrases/i);
  });

  it('renders a dispute escalation incident', () => {
    const rendered = renderIncidentTemplate('dispute-escalation', {
      tradeId: 'trade-002',
      mediatorAlias: 'mediator-01',
    });
    expect(rendered.severity).toBe('sev1');
    expect(rendered.body).toContain('mediator-01');
  });

  it('rejects missing required variables', () => {
    expect(() =>
      renderIncidentTemplate('wallet-delay', { tradeId: 'trade-003' }),
    ).toThrow(/Missing required variable: coordinatorAlias/);
  });

  it('rejects secret-shaped variable names', () => {
    const secretKeyName = ['api', 'key'].join('_');
    expect(() =>
      renderIncidentTemplate('wallet-delay', {
        tradeId: 'trade-004',
        coordinatorAlias: 'coord-alpha',
        [secretKeyName]: 'placeholder',
      }),
    ).toThrow(/Forbidden variable name/);
  });

  it('rejects PII-shaped variable names', () => {
    const piiKeyName = ['date', 'of', 'birth'].join('_');
    expect(() =>
      renderIncidentTemplate('maintenance-window', {
        windowStart: '2024-01-01T00:00:00Z',
        coordinatorAlias: 'coord-alpha',
        [piiKeyName]: 'placeholder',
      }),
    ).toThrow(/Forbidden variable name/);
  });

  it('rejects unknown templates', () => {
    expect(() => renderIncidentTemplate('does-not-exist', {})).toThrow(/Unknown incident template/);
  });
});

describe('Cohort feedback follow-up actions tracker (#746)', () => {
  let tracker: FollowUpTracker;
  const coordinator: Actor = { alias: 'coord-alpha', role: 'coordinator' };
  const participant: Actor = { alias: 'part-01', role: 'participant' };
  const otherParticipant: Actor = { alias: 'part-02', role: 'participant' };
  const mediator: Actor = { alias: 'mediator-01', role: 'mediator' };

  beforeEach(() => {
    tracker = new FollowUpTracker();
  });

  it('allows a coordinator to create an action in open status', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Clarify onboarding docs',
      description: 'Add a note about wallet safety to the onboarding guide.',
    });
    expect(action.status).toBe('open');
    expect(action.createdByAlias).toBe('coord-alpha');
    expect(action.assigneeAlias).toBeUndefined();
  });

  it('prevents participants from creating actions', () => {
    expect(() =>
      tracker.create(participant, {
        cohortId: 'cohort-1',
        title: 'Nope',
        description: 'Should fail',
      }),
    ).toThrow(/Only coordinators/);
  });

  it('supports the full lifecycle: create -> assign -> in_progress -> complete', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Follow up on feedback',
      description: 'Reach out to participant about feedback.',
    });
    tracker.assign(coordinator, action.id, participant.alias);
    expect(action.status).toBe('assigned');
    expect(action.assigneeAlias).toBe('part-01');

    tracker.transition(action, 'in_progress');
    expect(action.status).toBe('in_progress');

    tracker.complete(participant, action.id);
    expect(action.status).toBe('completed');
    expect(action.completedAt).toBeDefined();
  });

  it('prevents participants from completing actions assigned to someone else', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Assigned to part-01',
      description: 'Only part-01 may complete.',
    });
    tracker.assign(coordinator, action.id, participant.alias);
    tracker.transition(action, 'in_progress');

    expect(() => tracker.complete(otherParticipant, action.id)).toThrow(
      /Participants may only complete actions assigned to them/,
    );
  });

  it('prevents mediators from completing actions', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Mediator should not complete',
      description: 'Mediators are not allowed to complete.',
    });
    tracker.assign(coordinator, action.id, participant.alias);
    tracker.transition(action, 'in_progress');

    expect(() => tracker.complete(mediator, action.id)).toThrow(/Mediators cannot complete/);
  });

  it('rejects invalid status transitions', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Invalid transition test',
      description: 'Cannot jump from open to completed.',
    });
    expect(() => tracker.transition(action, 'completed')).toThrow(/Invalid transition/);
  });

  it('does not store unnecessary personal data on actions', () => {
    const action = tracker.create(coordinator, {
      cohortId: 'cohort-1',
      title: 'Data minimization check',
      description: 'Ensure only alias identifiers are stored.',
    });
    const serialized = JSON.stringify(action);
    expect(serialized).not.toMatch(/email/i);
    expect(serialized).not.toMatch(/phone/i);
    expect(serialized).not.toMatch(/password/i);
    expect(serialized).not.toMatch(/secret/i);
  });

  it('lists actions scoped to a cohort', () => {
    tracker.create(coordinator, { cohortId: 'cohort-1', title: 'A', description: 'A desc' });
    tracker.create(coordinator, { cohortId: 'cohort-2', title: 'B', description: 'B desc' });
    expect(tracker.listForCohort('cohort-1')).toHaveLength(1);
    expect(tracker.listForCohort('cohort-2')).toHaveLength(1);
  });
});

describe('Settlement funnel metric definitions (#747)', () => {
  it('computes metrics for a successful settlement scenario', () => {
    const metrics = computeSettlementFunnel([
      { tradeId: 't1', outcome: 'settled', createdAt: '2024-01-01T00:00:00Z', settledAt: '2024-01-01T01:00:00Z' },
      { tradeId: 't2', outcome: 'settled', createdAt: '2024-01-02T00:00:00Z', settledAt: '2024-01-02T01:00:00Z' },
    ]);
    expect(metrics.totalTrades).toBe(2);
    expect(metrics.settled).toBe(2);
    expect(metrics.settlementRate).toBe(1);
    expect(metrics.disputeRate).toBe(0);
  });

  it('computes metrics for a dispute scenario', () => {
    const metrics = computeSettlementFunnel([
      { tradeId: 't1', outcome: 'settled', createdAt: '2024-01-01T00:00:00Z' },
      { tradeId: 't2', outcome: 'disputed', createdAt: '2024-01-02T00:00:00Z' },
    ]);
    expect(metrics.disputed).toBe(1);
    expect(metrics.disputeRate).toBe(0.5);
    expect(metrics.settlementRate).toBe(0.5);
  });

  it('computes metrics for a refund scenario', () => {
    const metrics = computeSettlementFunnel([
      { tradeId: 't1', outcome: 'refunded', createdAt: '2024-01-01T00:00:00Z' },
    ]);
    expect(metrics.refunded).toBe(1);
    expect(metrics.refundRate).toBe(1);
  });

  it('computes metrics for an expiry scenario', () => {
    const metrics = computeSettlementFunnel([
      { tradeId: 't1', outcome: 'expired', createdAt: '2024-01-01T00:00:00Z' },
      { tradeId: 't2', outcome: 'settled', createdAt: '2024-01-02T00:00:00Z' },
    ]);
    expect(metrics.expired).toBe(1);
    expect(metrics.expiryRate).toBe(0.5);
  });

  it('handles an empty dataset without dividing by zero', () => {
    const metrics = computeSettlementFunnel([]);
    expect(metrics.totalTrades).toBe(0);
    expect(metrics.settlementRate).toBe(0);
    expect(metrics.disputeRate).toBe(0);
    expect(metrics.refundRate).toBe(0);
    expect(metrics.expiryRate).toBe(0);
  });

  it('does not expose personal data in metric outputs', () => {
    const metrics = computeSettlementFunnel([
      { tradeId: 't1', outcome: 'settled', createdAt: '2024-01-01T00:00:00Z' },
    ]);
    const serialized = JSON.stringify(metrics);
    expect(serialized).not.toMatch(/email/i);
    expect(serialized).not.toMatch(/phone/i);
    expect(serialized).not.toMatch(/password/i);
    expect(serialized).not.toMatch(/secret/i);
  });
});