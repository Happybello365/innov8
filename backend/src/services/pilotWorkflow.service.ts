import crypto from 'crypto';
import { logPiiAccess } from './piiAudit.service';
import { appendAuditEntry } from './auditChain.service';
import { isAllowedRole, PILOT_ALLOWED_ROLES } from './accessControl.service';
import { AppError, ErrorCode } from '../utils/errors';

/**
 * Pilot workflow service.
 *
 * Implements the four pilot workflows described in the README:
 *   1. Participant consent collection
 *   2. Pilot coordinator handover checklist
 *   3. Dispute escalation contact workflow
 *   4. Cooperative payout confirmation survey
 *
 * Design notes:
 *   - All workflows follow the README wallet, privacy, and dispute-escalation
 *     safeguards: no secrets are ever requested or stored, only the minimum
 *     personal data needed to complete the workflow is collected, and any read
 *     of a personal field is recorded through `logPiiAccess`.
 *   - Authorization reuses the shared access-control allowlists rather than
 *     duplicating role checks.
 *   - Coordinator handover actions are written to the tamper-evident audit
 *     chain via `appendAuditEntry` (AdminActionAudit entries with auditChain
 *     hashes).
 *   - Each workflow exports an explicit responsibilities map and completion
 *     point so the UI, docs, and tests agree on when a workflow is done.
 */

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type PilotRole = 'coordinator' | 'participant' | 'mediator';

export interface WorkflowActor {
  /** Stable identifier of the acting user (never an email or wallet secret). */
  userId: string;
  /** Role of the acting user within the pilot. */
  role: PilotRole;
}

export interface WorkflowResponsibility {
  coordinator: string[];
  participant: string[];
  /** Human-readable description of the point at which the workflow is complete. */
  completionPoint: string;
}

// ---------------------------------------------------------------------------
// Exported responsibility + completion-point constants
// ---------------------------------------------------------------------------

export const CONSENT_COLLECTION_RESPONSIBILITIES: WorkflowResponsibility = {
  coordinator: [
    'Invite the participant to the pilot and share the consent summary.',
    'Confirm the participant record exists before requesting consent.',
    'Review acknowledged consents; never request secrets or wallet credentials.',
  ],
  participant: [
    'Read the consent summary and acknowledge each consent item.',
    'Provide only the minimal fields required (display name and contact reference).',
  ],
  completionPoint:
    'Complete once the participant has acknowledged every required consent item.',
};

export const COORDINATOR_HANDOVER_RESPONSIBILITIES: WorkflowResponsibility = {
  coordinator: [
    'Create the handover checklist for the incoming coordinator.',
    'Acknowledge each handover item as it is transferred.',
    'Record handover actions in the audit chain.',
  ],
  participant: [
    'Confirm receipt of pilot access and escalation contacts.',
    'Acknowledge any participant-facing handover items assigned to them.',
  ],
  completionPoint:
    'Complete once every handover checklist item has been acknowledged.',
};

export const DISPUTE_ESCALATION_RESPONSIBILITIES: WorkflowResponsibility = {
  coordinator: [
    'Record the escalation contact for each dispute stage (coordinator, mediator).',
    'Keep contact references non-secret (role mailbox or support handle only).',
    'Acknowledge escalation contacts so participants know where to escalate.',
  ],
  participant: [
    'Acknowledge the escalation contacts before raising a dispute.',
    'Escalate through the recorded contacts; never share wallet secrets.',
  ],
  completionPoint:
    'Complete once all escalation contacts have been recorded and acknowledged.',
};

export const PAYOUT_CONFIRMATION_RESPONSIBILITIES: WorkflowResponsibility = {
  coordinator: [
    'Record the payout intent reference for the cooperative payout.',
    'Confirm the payout was received by the cooperative.',
  ],
  participant: [
    'Confirm receipt of the cooperative payout against the payout intent.',
    'Report any discrepancy through the dispute escalation workflow.',
  ],
  completionPoint:
    'Complete once the participant has recorded a payout confirmation.',
};

// ---------------------------------------------------------------------------
// In-memory stores (pilot scope)
// ---------------------------------------------------------------------------

export interface ConsentRecord {
  consentId: string;
  participantId: string;
  consentVersion: string;
  /** Minimal personal fields only; never secrets. */
  displayName?: string;
  contactReference?: string;
  acknowledged: boolean;
  acknowledgedAt?: string;
  createdAt: string;
}

export interface HandoverChecklistItem {
  itemId: string;
  label: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface HandoverChecklist {
  checklistId: string;
  fromCoordinatorId: string;
  toCoordinatorId: string;
  items: HandoverChecklistItem[];
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface EscalationContact {
  contactId: string;
  role: PilotRole;
  /** Non-secret contact reference (e.g. role mailbox or support handle). */
  contactReference: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  createdAt: string;
}

export interface PayoutConfirmation {
  confirmationId: string;
  payoutIntentId: string;
  participantId: string;
  confirmed: boolean;
  note?: string;
  createdAt: string;
}

const consentStore = new Map<string, ConsentRecord>();
const checklistStore = new Map<string, HandoverChecklist>();
const escalationStore = new Map<string, EscalationContact>();
const payoutConfirmationStore = new Map<string, PayoutConfirmation>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function assertAuthorized(actor: WorkflowActor, allowedRoles: readonly PilotRole[]): void {
  if (!actor || !actor.userId) {
    throw new AppError(ErrorCode.UNAUTHORIZED, 'Actor is required for pilot workflow actions.');
  }
  if (!isAllowedRole(actor.role, allowedRoles)) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      `Role "${actor.role}" is not permitted to perform this pilot workflow action.`,
    );
  }
}

/**
 * Rejects values that look like secrets so the pilot never stores credentials.
 * This is a defensive guard, not a validator of real secrets.
 */
function assertNoSecret(value: string | undefined, fieldName: string): void {
  if (!value) return;
  const lowered = value.toLowerCase();
  const secretMarkers = ['secret', 'private key', 'seed phrase', 'mnemonic', 'password'];
  if (secretMarkers.some((marker) => lowered.includes(marker))) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      `Field "${fieldName}" must not contain secret material.`,
    );
  }
}

// ---------------------------------------------------------------------------
// 1. Participant consent collection
// ---------------------------------------------------------------------------

export function createConsentRecord(
  actor: WorkflowActor,
  input: {
    participantId: string;
    consentVersion: string;
    displayName?: string;
    contactReference?: string;
  },
): ConsentRecord {
  assertAuthorized(actor, PILOT_ALLOWED_ROLES);
  if (!input.participantId || !input.consentVersion) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'participantId and consentVersion are required to create a consent record.',
    );
  }
  assertNoSecret(input.contactReference, 'contactReference');

  const record: ConsentRecord = {
    consentId: newId('consent'),
    participantId: input.participantId,
    consentVersion: input.consentVersion,
    displayName: input.displayName,
    contactReference: input.contactReference,
    acknowledged: false,
    createdAt: new Date().toISOString(),
  };
  consentStore.set(record.consentId, record);
  return record;
}

export function acknowledgeConsent(
  actor: WorkflowActor,
  consentId: string,
): ConsentRecord {
  assertAuthorized(actor, ['participant', 'coordinator']);
  const record = consentStore.get(consentId);
  if (!record) {
    throw new AppError(ErrorCode.NOT_FOUND, `Consent record "${consentId}" was not found.`);
  }
  if (record.acknowledged) {
    return record;
  }
  record.acknowledged = true;
  record.acknowledgedAt = new Date().toISOString();
  consentStore.set(consentId, record);
  return record;
}

export function getConsentRecord(
  actor: WorkflowActor,
  consentId: string,
): ConsentRecord {
  assertAuthorized(actor, PILOT_ALLOWED_ROLES);
  const record = consentStore.get(consentId);
  if (!record) {
    throw new AppError(ErrorCode.NOT_FOUND, `Consent record "${consentId}" was not found.`);
  }
  // Log PII access only if a personal field is actually read.
  if (record.displayName || record.contactReference) {
    logPiiAccess({
      actorId: actor.userId,
      resourceType: 'pilot_consent',
      resourceId: record.consentId,
      fields: [
        ...(record.displayName ? ['displayName'] : []),
        ...(record.contactReference ? ['contactReference'] : []),
      ],
    });
  }
  return record;
}

export function isConsentWorkflowComplete(consentId: string): boolean {
  const record = consentStore.get(consentId);
  return Boolean(record && record.acknowledged);
}

// ---------------------------------------------------------------------------
// 2. Pilot coordinator handover checklist
// ---------------------------------------------------------------------------

export function createHandoverChecklist(
  actor: WorkflowActor,
  input: {
    fromCoordinatorId: string;
    toCoordinatorId: string;
    items: Array<{ label: string }>;
  },
): HandoverChecklist {
  assertAuthorized(actor, ['coordinator']);
  if (!input.fromCoordinatorId || !input.toCoordinatorId) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'fromCoordinatorId and toCoordinatorId are required.',
    );
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'At least one handover checklist item is required.',
    );
  }

  const checklist: HandoverChecklist = {
    checklistId: newId('handover'),
    fromCoordinatorId: input.fromCoordinatorId,
    toCoordinatorId: input.toCoordinatorId,
    items: input.items.map((item) => ({
      itemId: newId('item'),
      label: item.label,
      acknowledged: false,
    })),
    completed: false,
    createdAt: new Date().toISOString(),
  };
  checklistStore.set(checklist.checklistId, checklist);

  appendAuditEntry({
    actorId: actor.userId,
    action: 'pilot.handover.create',
    targetId: checklist.checklistId,
    metadata: {
      fromCoordinatorId: checklist.fromCoordinatorId,
      toCoordinatorId: checklist.toCoordinatorId,
      itemCount: checklist.items.length,
    },
  });

  return checklist;
}

export function acknowledgeHandoverItem(
  actor: WorkflowActor,
  checklistId: string,
  itemId: string,
): HandoverChecklist {
  assertAuthorized(actor, ['coordinator']);
  const checklist = checklistStore.get(checklistId);
  if (!checklist) {
    throw new AppError(ErrorCode.NOT_FOUND, `Handover checklist "${checklistId}" was not found.`);
  }
  const item = checklist.items.find((i) => i.itemId === itemId);
  if (!item) {
    throw new AppError(ErrorCode.NOT_FOUND, `Handover item "${itemId}" was not found.`);
  }
  if (!item.acknowledged) {
    item.acknowledged = true;
    item.acknowledgedBy = actor.userId;
    item.acknowledgedAt = new Date().toISOString();
  }

  const allAcknowledged = checklist.items.every((i) => i.acknowledged);
  if (allAcknowledged && !checklist.completed) {
    checklist.completed = true;
    checklist.completedAt = new Date().toISOString();
  }
  checklistStore.set(checklistId, checklist);

  appendAuditEntry({
    actorId: actor.userId,
    action: 'pilot.handover.acknowledge',
    targetId: checklistId,
    metadata: {
      itemId,
      completed: checklist.completed,
    },
  });

  return checklist;
}

export function getHandoverChecklist(
  actor: WorkflowActor,
  checklistId: string,
): HandoverChecklist {
  assertAuthorized(actor, ['coordinator', 'participant']);
  const checklist = checklistStore.get(checklistId);
  if (!checklist) {
    throw new AppError(ErrorCode.NOT_FOUND, `Handover checklist "${checklistId}" was not found.`);
  }
  return checklist;
}

export function isHandoverWorkflowComplete(checklistId: string): boolean {
  const checklist = checklistStore.get(checklistId);
  return Boolean(checklist && checklist.completed);
}

// ---------------------------------------------------------------------------
// 3. Dispute escalation contact workflow
// ---------------------------------------------------------------------------

export function recordEscalationContact(
  actor: WorkflowActor,
  input: {
    role: PilotRole;
    contactReference: string;
  },
): EscalationContact {
  // Reuse the dispute/mediator allowlist authorization.
  assertAuthorized(actor, ['coordinator', 'mediator']);
  if (!input.role || !input.contactReference) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'role and contactReference are required to record an escalation contact.',
    );
  }
  assertNoSecret(input.contactReference, 'contactReference');

  const contact: EscalationContact = {
    contactId: newId('escalation'),
    role: input.role,
    contactReference: input.contactReference,
    acknowledged: false,
    createdAt: new Date().toISOString(),
  };
  escalationStore.set(contact.contactId, contact);
  return contact;
}

export function acknowledgeEscalationContact(
  actor: WorkflowActor,
  contactId: string,
): EscalationContact {
  assertAuthorized(actor, ['coordinator', 'participant', 'mediator']);
  const contact = escalationStore.get(contactId);
  if (!contact) {
    throw new AppError(ErrorCode.NOT_FOUND, `Escalation contact "${contactId}" was not found.`);
  }
  if (!contact.acknowledged) {
    contact.acknowledged = true;
    contact.acknowledgedBy = actor.userId;
    contact.acknowledgedAt = new Date().toISOString();
  }
  escalationStore.set(contactId, contact);
  return contact;
}

export function getEscalationContact(
  actor: WorkflowActor,
  contactId: string,
): EscalationContact {
  assertAuthorized(actor, PILOT_ALLOWED_ROLES);
  const contact = escalationStore.get(contactId);
  if (!contact) {
    throw new AppError(ErrorCode.NOT_FOUND, `Escalation contact "${contactId}" was not found.`);
  }
  return contact;
}

export function isEscalationWorkflowComplete(contactIds: string[]): boolean {
  if (!contactIds || contactIds.length === 0) return false;
  return contactIds.every((id) => {
    const contact = escalationStore.get(id);
    return Boolean(contact && contact.acknowledged);
  });
}

// ---------------------------------------------------------------------------
// 4. Cooperative payout confirmation survey
// ---------------------------------------------------------------------------

export function recordPayoutConfirmation(
  actor: WorkflowActor,
  input: {
    payoutIntentId: string;
    participantId: string;
    confirmed: boolean;
    note?: string;
  },
): PayoutConfirmation {
  assertAuthorized(actor, ['participant', 'coordinator']);
  if (!input.payoutIntentId || !input.participantId) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'payoutIntentId and participantId are required to record a payout confirmation.',
    );
  }
  assertNoSecret(input.note, 'note');

  const confirmation: PayoutConfirmation = {
    confirmationId: newId('payout'),
    payoutIntentId: input.payoutIntentId,
    participantId: input.participantId,
    confirmed: Boolean(input.confirmed),
    note: input.note,
    createdAt: new Date().toISOString(),
  };
  payoutConfirmationStore.set(confirmation.confirmationId, confirmation);
  return confirmation;
}

export function getPayoutConfirmation(
  actor: WorkflowActor,
  confirmationId: string,
): PayoutConfirmation {
  assertAuthorized(actor, PILOT_ALLOWED_ROLES);
  const confirmation = payoutConfirmationStore.get(confirmationId);
  if (!confirmation) {
    throw new AppError(
      ErrorCode.NOT_FOUND,
      `Payout confirmation "${confirmationId}" was not found.`,
    );
  }
  return confirmation;
}

export function isPayoutWorkflowComplete(confirmationId: string): boolean {
  const confirmation = payoutConfirmationStore.get(confirmationId);
  return Boolean(confirmation && confirmation.confirmed);
}

// ---------------------------------------------------------------------------
// Test-only reset helper
// ---------------------------------------------------------------------------

export function __resetPilotWorkflowStores(): void {
  consentStore.clear();
  checklistStore.clear();
  escalationStore.clear();
  payoutConfirmationStore.clear();
}