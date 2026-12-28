import { describe, it, expect, beforeEach } from 'vitest';
import {
  createConsentRecord,
  acknowledgeConsent,
  completeConsent,
  isConsentComplete,
  CONSENT_REQUIRED_FIELDS,
  CONSENT_FORBIDDEN_FIELDS,
  type ConsentRecord,
} from '../pilot/consentWorkflow';
import {
  createHandoverChecklist,
  acknowledgeChecklistItem,
  completeHandoverChecklist,
  isHandoverComplete,
  HANDOVER_CHECKLIST_ITEMS,
  type HandoverChecklist,
} from '../pilot/handoverChecklist';
import {
  createEscalationContact,
  authorizeEscalationContact,
  ESCALATION_ROLES,
  ESCALATION_ALLOWED_FIELDS,
  type EscalationContact,
} from '../pilot/escalationContact';
import {
  createPayoutSurvey,
  submitPayoutSurvey,
  isPayoutSurveyComplete,
  PAYOUT_SURVEY_FIELDS,
  type PayoutSurvey,
} from '../pilot/payoutSurvey';
import {
  transitionDispute,
  DISPUTE_TRANSITIONS,
  type DisputeState,
} from '../disputes/stateMachine';
import {
  createPayoutIntent,
  type PayoutIntent,
} from '../payouts/payoutIntent';
import {
  exportUserData,
  eraseUserData,
} from '../privacy/dataRights';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const COORDINATOR = { id: 'coord-1', role: 'coordinator' as const };
const PARTICIPANT = { id: 'part-1', role: 'participant' as const };
const MEDIATOR = { id: 'med-1', role: 'mediator' as const };
const OUTSIDER = { id: 'user-1', role: 'participant' as const };

function makeValidConsentInput() {
  return {
    participantId: PARTICIPANT.id,
    coordinatorId: COORDINATOR.id,
    cooperativeId: 'coop-1',
    consentVersion: '1.0',
    acknowledgedAt: new Date('2025-01-01T00:00:00Z').toISOString(),
  };
}

// ---------------------------------------------------------------------------
// #737 Participant consent collection workflow
// ---------------------------------------------------------------------------

describe('pilot consent collection workflow (#737)', () => {
  it('creates a consent record in pending state', () => {
    const record = createConsentRecord(makeValidConsentInput());
    expect(record.status).toBe('pending');
    expect(isConsentComplete(record)).toBe(false);
  });

  it('does not complete consent before acknowledgement', () => {
    const record = createConsentRecord(makeValidConsentInput());
    expect(() => completeConsent(record)).toThrow(/acknowledg/i);
    expect(isConsentComplete(record)).toBe(false);
  });

  it('completes consent only after acknowledgement', () => {
    let record = createConsentRecord(makeValidConsentInput());
    record = acknowledgeConsent(record, PARTICIPANT.id);
    expect(record.status).toBe('acknowledged');
    record = completeConsent(record);
    expect(record.status).toBe('complete');
    expect(isConsentComplete(record)).toBe(true);
  });

  it('rejects acknowledgement from a non-participant', () => {
    const record = createConsentRecord(makeValidConsentInput());
    expect(() => acknowledgeConsent(record, COORDINATOR.id)).toThrow(/participant/i);
  });

  it('rejects secret or unnecessary fields in consent input', () => {
    const forbidden = ['privateKey', 'seedPhrase', 'password', 'ssn', 'dateOfBirth'];
    for (const field of forbidden) {
      expect(CONSENT_FORBIDDEN_FIELDS).toContain(field);
      const input = { ...makeValidConsentInput(), [field]: 'should-not-be-here' };
      expect(() => createConsentRecord(input as never)).toThrow(/forbidden|unnecessary|secret/i);
    }
  });

  it('only requires minimal consent fields', () => {
    expect(CONSENT_REQUIRED_FIELDS).toEqual(
      expect.arrayContaining(['participantId', 'coordinatorId', 'cooperativeId', 'consentVersion']),
    );
    expect(CONSENT_REQUIRED_FIELDS).not.toContain('privateKey');
    expect(CONSENT_REQUIRED_FIELDS).not.toContain('email');
  });

  it('is idempotent when completing an already-complete consent', () => {
    let record = createConsentRecord(makeValidConsentInput());
    record = acknowledgeConsent(record, PARTICIPANT.id);
    record = completeConsent(record);
    const again = completeConsent(record);
    expect(again.status).toBe('complete');
    expect(again.completedAt).toBe(record.completedAt);
  });
});

// ---------------------------------------------------------------------------
// #738 Pilot coordinator handover checklist
// ---------------------------------------------------------------------------

describe('pilot coordinator handover checklist (#738)', () => {
  it('creates a checklist with all items unacknowledged', () => {
    const checklist = createHandoverChecklist({
      coordinatorId: COORDINATOR.id,
      participantId: PARTICIPANT.id,
      cooperativeId: 'coop-1',
    });
    expect(checklist.items).toHaveLength(HANDOVER_CHECKLIST_ITEMS.length);
    expect(checklist.items.every((i) => !i.acknowledged)).toBe(true);
    expect(isHandoverComplete(checklist)).toBe(false);
  });

  it('cannot complete until every item is acknowledged', () => {
    let checklist = createHandoverChecklist({
      coordinatorId: COORDINATOR.id,
      participantId: PARTICIPANT.id,
      cooperativeId: 'coop-1',
    });
    expect(() => completeHandoverChecklist(checklist)).toThrow(/acknowledg/i);

    // Acknowledge all but the last item.
    for (let i = 0; i < HANDOVER_CHECKLIST_ITEMS.length - 1; i++) {
      checklist = acknowledgeChecklistItem(checklist, HANDOVER_CHECKLIST_ITEMS[i].id, COORDINATOR.id);
    }
    expect(() => completeHandoverChecklist(checklist)).toThrow(/acknowledg/i);

    // Acknowledge the final item.
    checklist = acknowledgeChecklistItem(
      checklist,
      HANDOVER_CHECKLIST_ITEMS[HANDOVER_CHECKLIST_ITEMS.length - 1].id,
      COORDINATOR.id,
    );
    checklist = completeHandoverChecklist(checklist);
    expect(isHandoverComplete(checklist)).toBe(true);
  });

  it('writes an audit entry for each acknowledgement and completion', () => {
    let checklist = createHandoverChecklist({
      coordinatorId: COORDINATOR.id,
      participantId: PARTICIPANT.id,
      cooperativeId: 'coop-1',
    });
    for (const item of HANDOVER_CHECKLIST_ITEMS) {
      checklist = acknowledgeChecklistItem(checklist, item.id, COORDINATOR.id);
    }
    checklist = completeHandoverChecklist(checklist);

    const audit = checklist.audit;
    expect(audit.length).toBe(HANDOVER_CHECKLIST_ITEMS.length + 1);
    expect(audit.filter((e) => e.action === 'item_acknowledged')).toHaveLength(
      HANDOVER_CHECKLIST_ITEMS.length,
    );
    expect(audit.filter((e) => e.action === 'checklist_completed')).toHaveLength(1);
    for (const entry of audit) {
      expect(entry.actorId).toBe(COORDINATOR.id);
      expect(entry.timestamp).toBeTruthy();
    }
  });

  it('rejects acknowledgement from a non-coordinator', () => {
    const checklist = createHandoverChecklist({
      coordinatorId: COORDINATOR.id,
      participantId: PARTICIPANT.id,
      cooperativeId: 'coop-1',
    });
    expect(() =>
      acknowledgeChecklistItem(checklist, HANDOVER_CHECKLIST_ITEMS[0].id, PARTICIPANT.id),
    ).toThrow(/coordinator/i);
  });
});

// ---------------------------------------------------------------------------
// #739 Dispute escalation contact workflow
// ---------------------------------------------------------------------------

describe('pilot dispute escalation contact workflow (#739)', () => {
  it('allows coordinator and mediator to create escalation contacts', () => {
    for (const role of ['coordinator', 'mediator'] as const) {
      const actor = role === 'coordinator' ? COORDINATOR : MEDIATOR;
      const contact = createEscalationContact(
        {
          disputeId: 'dispute-1',
          contactMethod: 'in-app',
          contactHandle: 'pilot-escalation',
          reason: 'Participant requested escalation',
        },
        actor,
      );
      expect(contact.disputeId).toBe('dispute-1');
      expect(contact.createdBy).toBe(actor.id);
    }
    expect(ESCALATION_ROLES).toEqual(['coordinator', 'mediator']);
  });

  it('rejects escalation contact creation by participants and outsiders', () => {
    const input = {
      disputeId: 'dispute-1',
      contactMethod: 'in-app',
      contactHandle: 'pilot-escalation',
      reason: 'Participant requested escalation',
    };
    expect(() => createEscalationContact(input, PARTICIPANT)).toThrow(/authoriz/i);
    expect(() => createEscalationContact(input, OUTSIDER)).toThrow(/authoriz/i);
  });

  it('authorizes only coordinator or mediator to act on an escalation contact', () => {
    const contact = createEscalationContact(
      {
        disputeId: 'dispute-1',
        contactMethod: 'in-app',
        contactHandle: 'pilot-escalation',
        reason: 'Participant requested escalation',
      },
      COORDINATOR,
    );
    expect(authorizeEscalationContact(contact, COORDINATOR)).toBe(true);
    expect(authorizeEscalationContact(contact, MEDIATOR)).toBe(true);
    expect(authorizeEscalationContact(contact, PARTICIPANT)).toBe(false);
    expect(authorizeEscalationContact(contact, OUTSIDER)).toBe(false);
  });

  it('stores only minimal data and rejects secrets or unnecessary personal data', () => {
    expect(ESCALATION_ALLOWED_FIELDS).toEqual(
      expect.arrayContaining(['disputeId', 'contactMethod', 'contactHandle', 'reason']),
    );
    expect(ESCALATION_ALLOWED_FIELDS).not.toContain('privateKey');
    expect(ESCALATION_ALLOWED_FIELDS).not.toContain('ssn');
    expect(ESCALATION_ALLOWED_FIELDS).not.toContain('dateOfBirth');

    const withSecret = {
      disputeId: 'dispute-1',
      contactMethod: 'in-app',
      contactHandle: 'pilot-escalation',
      reason: 'Participant requested escalation',
      privateKey: 'should-not-be-here',
    };
    expect(() => createEscalationContact(withSecret as never, COORDINATOR)).toThrow(
      /forbidden|unnecessary|secret/i,
    );
  });
});

// ---------------------------------------------------------------------------
// #740 Cooperative payout confirmation survey
// ---------------------------------------------------------------------------

describe('pilot cooperative payout confirmation survey (#740)', () => {
  function makeSurveyInput() {
    return {
      participantId: PARTICIPANT.id,
      cooperativeId: 'coop-1',
      payoutIntentId: 'payout-1',
    };
  }

  function makeSurveyResponses(): Record<string, string | boolean> {
    const responses: Record<string, string | boolean> = {};
    for (const field of PAYOUT_SURVEY_FIELDS) {
      responses[field.id] = field.type === 'boolean' ? true : 'confirmed';
    }
    return responses;
  }

  it('creates a survey in pending state', () => {
    const survey = createPayoutSurvey(makeSurveyInput());
    expect(survey.status).toBe('pending');
    expect(isPayoutSurveyComplete(survey)).toBe(false);
  });

  it('completes only when all survey fields are answered', () => {
    let survey = createPayoutSurvey(makeSurveyInput());
    const partial = makeSurveyResponses();
    delete partial[PAYOUT_SURVEY_FIELDS[0].id];
    expect(() => submitPayoutSurvey(survey, partial)).toThrow(/required|missing/i);

    survey = submitPayoutSurvey(survey, makeSurveyResponses());
    expect(survey.status).toBe('complete');
    expect(isPayoutSurveyComplete(survey)).toBe(true);
  });

  it('is idempotent when submitting the same survey twice', () => {
    let survey = createPayoutSurvey(makeSurveyInput());
    const responses = makeSurveyResponses();
    survey = submitPayoutSurvey(survey, responses);
    const firstCompletedAt = survey.completedAt;
    const again = submitPayoutSurvey(survey, responses);
    expect(again.status).toBe('complete');
    expect(again.completedAt).toBe(firstCompletedAt);
    expect(again.responses).toEqual(survey.responses);
  });

  it('rejects secret or unnecessary fields in survey responses', () => {
    const responses = { ...makeSurveyResponses(), privateKey: 'should-not-be-here' };
    const survey = createPayoutSurvey(makeSurveyInput());
    expect(() => submitPayoutSurvey(survey, responses as never)).toThrow(
      /forbidden|unnecessary|secret/i,
    );
  });
});

// ---------------------------------------------------------------------------
// Regression coverage: existing behavior must remain unchanged
// ---------------------------------------------------------------------------

describe('regression: dispute transitions remain unchanged', () => {
  it('allows the documented dispute state transitions', () => {
    const states: DisputeState[] = ['open', 'under_review', 'resolved', 'escalated', 'closed'];
    for (const from of states) {
      const allowed = DISPUTE_TRANSITIONS[from] ?? [];
      for (const to of allowed) {
        expect(() => transitionDispute(from, to)).not.toThrow();
      }
    }
  });

  it('rejects invalid dispute transitions', () => {
    expect(() => transitionDispute('closed', 'open')).toThrow();
    expect(() => transitionDispute('resolved', 'under_review')).toThrow();
  });
});

describe('regression: payout intent idempotency remains unchanged', () => {
  it('returns the same payout intent for the same idempotency key', () => {
    const input = {
      cooperativeId: 'coop-1',
      participantId: PARTICIPANT.id,
      amount: 1000,
      currency: 'USD',
      idempotencyKey: 'payout-key-1',
    };
    const first: PayoutIntent = createPayoutIntent(input);
    const second: PayoutIntent = createPayoutIntent(input);
    expect(second.id).toBe(first.id);
    expect(second.amount).toBe(first.amount);
  });

  it('creates distinct payout intents for different idempotency keys', () => {
    const base = {
      cooperativeId: 'coop-1',
      participantId: PARTICIPANT.id,
      amount: 1000,
      currency: 'USD',
    };
    const first = createPayoutIntent({ ...base, idempotencyKey: 'payout-key-a' });
    const second = createPayoutIntent({ ...base, idempotencyKey: 'payout-key-b' });
    expect(second.id).not.toBe(first.id);
  });
});

describe('regression: privacy export and erase behavior remains unchanged', () => {
  beforeEach(() => {
    // No shared state; each test uses a fresh user id.
  });

  it('exports only the user data belonging to the requesting user', () => {
    const exported = exportUserData(PARTICIPANT.id);
    expect(exported).toBeDefined();
    expect(exported.userId).toBe(PARTICIPANT.id);
    expect(JSON.stringify(exported)).not.toContain(COORDINATOR.id);
  });

  it('erases user data and reports what was removed', () => {
    const result = eraseUserData(PARTICIPANT.id);
    expect(result).toBeDefined();
    expect(result.userId).toBe(PARTICIPANT.id);
    expect(result.erased).toBe(true);
  });

  it('does not expose secrets in exported data', () => {
    const exported = exportUserData(PARTICIPANT.id);
    const serialized = JSON.stringify(exported);
    expect(serialized).not.toMatch(/privateKey|seedPhrase|password/i);
  });
});