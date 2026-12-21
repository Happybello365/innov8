import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validateRequest.middleware';
import { accessControl } from '../middleware/accessControl.middleware';
import { logger } from '../utils/logger';

/**
 * Pilot workflow routes.
 *
 * Covers the four pilot workflows described in the README guidance:
 *  1. Participant consent collection (#737)
 *  2. Pilot coordinator handover checklist (#738)
 *  3. Dispute escalation contact workflow (#739)
 *  4. Cooperative payout confirmation survey (#740)
 *
 * Safeguards enforced here:
 *  - Authorization: authenticated users only; coordinator/mediator actions are
 *    restricted via the accessControl allowlist.
 *  - Data minimization: schemas accept only the fields required to complete a
 *    workflow and reject secret-like fields (private keys, seed phrases,
 *    passwords, tokens, etc.).
 *  - Wallet safety: no endpoint ever asks for or stores wallet secrets.
 *  - Dispute escalation: escalation contacts are recorded as role-based
 *    references, never as raw credentials.
 */

const router = Router();

// ---------------------------------------------------------------------------
// Shared validation helpers
// ---------------------------------------------------------------------------

/**
 * Rejects any payload that appears to contain secret material. This is a
 * defense-in-depth check on top of the strict zod schemas below: even if a
 * field is added later, secret-like keys or values are refused.
 */
const SECRET_KEY_PATTERN =
  /(private[_-]?key|seed[_-]?phrase|mnemonic|passphrase|password|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|bearer|credential)/i;

const SECRET_VALUE_PATTERN =
  /(-----BEGIN [A-Z ]*PRIVATE KEY-----|sk_live_|rk_live_|sk_test_|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})/;

function containsSecretLikeField(value: unknown, depth = 0): boolean {
  if (depth > 6 || value === null || value === undefined) return false;
  if (typeof value === 'string') {
    return SECRET_VALUE_PATTERN.test(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsSecretLikeField(item, depth + 1));
  }
  if (typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(key)) return true;
      if (containsSecretLikeField(nested, depth + 1)) return true;
    }
  }
  return false;
}

const noSecretFields = z
  .unknown()
  .refine((value) => !containsSecretLikeField(value), {
    message:
      'Payload must not contain secrets or credentials. Never share private keys, seed phrases, passwords, or tokens.',
  });

const trimmedString = (max: number) => z.string().trim().min(1).max(max);

const isoDateString = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Must be a valid ISO-8601 date string',
  });

const workflowIdParam = z.object({
  workflowId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid workflow identifier'),
});

// ---------------------------------------------------------------------------
// In-memory workflow store (pilot scope)
// ---------------------------------------------------------------------------
// Pilot workflows are lightweight records keyed by workflowId. A persistent
// store can replace this without changing the route contracts.

type WorkflowStatus =
  | 'pending'
  | 'acknowledged'
  | 'completed'
  | 'escalated';

interface WorkflowRecord {
  workflowId: string;
  type:
    | 'participant_consent'
    | 'coordinator_handover'
    | 'dispute_escalation'
    | 'payout_confirmation';
  status: WorkflowStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  data: Record<string, unknown>;
  acknowledgements: Array<{ userId: string; at: string }>;
}

const workflowStore = new Map<string, WorkflowRecord>();

function nowIso(): string {
  return new Date().toISOString();
}

function getActorId(req: Request): string {
  const user = (req as Request & { user?: { id?: string; sub?: string } }).user;
  return user?.id ?? user?.sub ?? 'unknown';
}

function getActorRoles(req: Request): string[] {
  const user = (req as Request & { user?: { roles?: string[]; role?: string } }).user;
  if (Array.isArray(user?.roles)) return user!.roles;
  if (typeof user?.role === 'string') return [user.role];
  return [];
}

function isCoordinatorOrMediator(req: Request): boolean {
  const roles = getActorRoles(req).map((role) => role.toLowerCase());
  return roles.includes('coordinator') || roles.includes('mediator') || roles.includes('admin');
}

function sendWorkflowResponse(res: Response, record: WorkflowRecord, message: string) {
  return res.status(200).json({
    workflowId: record.workflowId,
    type: record.type,
    status: record.status,
    complete: record.status === 'completed',
    message,
    updatedAt: record.updatedAt,
  });
}

// ---------------------------------------------------------------------------
// 1. Participant consent collection workflow (#737)
// ---------------------------------------------------------------------------

const participantConsentSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    participantDisplayName: trimmedString(120),
    consentVersion: trimmedString(32),
    consentGiven: z.literal(true),
    walletAddress: z
      .string()
      .trim()
      .max(128)
      .regex(/^[A-Za-z0-9:_-]+$/, 'Wallet address must be a public address only')
      .optional(),
    contactPreference: z.enum(['in_app', 'email']).default('in_app'),
    contactHandle: trimmedString(254).optional(),
    acknowledgedSafeguards: z.literal(true),
  })
  .strict()
  .and(noSecretFields);

const participantConsentAckSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    acknowledged: z.literal(true),
  })
  .strict()
  .and(noSecretFields);

router.post(
  '/consent',
  authMiddleware,
  validateRequest({ body: participantConsentSchema }),
  (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof participantConsentSchema>;
    const actorId = getActorId(req);
    const timestamp = nowIso();

    const record: WorkflowRecord = {
      workflowId: body.workflowId,
      type: 'participant_consent',
      status: 'pending',
      createdBy: actorId,
      createdAt: timestamp,
      updatedAt: timestamp,
      data: {
        participantDisplayName: body.participantDisplayName,
        consentVersion: body.consentVersion,
        consentGiven: body.consentGiven,
        walletAddress: body.walletAddress,
        contactPreference: body.contactPreference,
        contactHandle: body.contactHandle,
        acknowledgedSafeguards: body.acknowledgedSafeguards,
      },
      acknowledgements: [],
    };

    workflowStore.set(record.workflowId, record);
    logger.info('pilot.consent.submitted', {
      workflowId: record.workflowId,
      actorId,
    });

    return res.status(201).json({
      workflowId: record.workflowId,
      type: record.type,
      status: record.status,
      complete: false,
      message:
        'Consent recorded. A coordinator must acknowledge before the workflow is complete.',
      updatedAt: record.updatedAt,
    });
  },
);

router.post(
  '/consent/:workflowId/acknowledge',
  authMiddleware,
  accessControl({ allow: ['coordinator', 'mediator', 'admin'] }),
  validateRequest({ params: workflowIdParam, body: participantConsentAckSchema }),
  (req: Request, res: Response) => {
    const { workflowId } = req.params as z.infer<typeof workflowIdParam>;
    const record = workflowStore.get(workflowId);

    if (!record || record.type !== 'participant_consent') {
      return res.status(404).json({ error: 'Consent workflow not found' });
    }

    const actorId = getActorId(req);
    record.acknowledgements.push({ userId: actorId, at: nowIso() });
    record.status = 'completed';
    record.updatedAt = nowIso();
    workflowStore.set(workflowId, record);

    logger.info('pilot.consent.acknowledged', { workflowId, actorId });

    return sendWorkflowResponse(
      res,
      record,
      'Consent acknowledged. Participant consent workflow is complete.',
    );
  },
);

// ---------------------------------------------------------------------------
// 2. Pilot coordinator handover checklist (#738)
// ---------------------------------------------------------------------------

const handoverChecklistItemSchema = z
  .object({
    itemId: trimmedString(64),
    label: trimmedString(200),
    done: z.boolean(),
  })
  .strict();

const handoverCreateSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    outgoingCoordinator: trimmedString(120),
    incomingCoordinator: trimmedString(120),
    checklist: z.array(handoverChecklistItemSchema).min(1).max(50),
    notes: trimmedString(2000).optional(),
  })
  .strict()
  .and(noSecretFields);

const handoverAckSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    acknowledged: z.literal(true),
  })
  .strict()
  .and(noSecretFields);

const handoverCompleteSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    completedAt: isoDateString.optional(),
  })
  .strict()
  .and(noSecretFields);

router.post(
  '/handover',
  authMiddleware,
  accessControl({ allow: ['coordinator', 'mediator', 'admin'] }),
  validateRequest({ body: handoverCreateSchema }),
  (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof handoverCreateSchema>;
    const actorId = getActorId(req);
    const timestamp = nowIso();

    const record: WorkflowRecord = {
      workflowId: body.workflowId,
      type: 'coordinator_handover',
      status: 'pending',
      createdBy: actorId,
      createdAt: timestamp,
      updatedAt: timestamp,
      data: {
        outgoingCoordinator: body.outgoingCoordinator,
        incomingCoordinator: body.incomingCoordinator,
        checklist: body.checklist,
        notes: body.notes,
      },
      acknowledgements: [],
    };

    workflowStore.set(record.workflowId, record);
    logger.info('pilot.handover.created', { workflowId: record.workflowId, actorId });

    return res.status(201).json({
      workflowId: record.workflowId,
      type: record.type,
      status: record.status,
      complete: false,
      message:
        'Handover checklist created. Incoming coordinator must acknowledge, then a coordinator marks it complete.',
      updatedAt: record.updatedAt,
    });
  },
);

router.post(
  '/handover/:workflowId/acknowledge',
  authMiddleware,
  accessControl({ allow: ['coordinator', 'mediator', 'admin'] }),
  validateRequest({ params: workflowIdParam, body: handoverAckSchema }),
  (req: Request, res: Response) => {
    const { workflowId } = req.params as z.infer<typeof workflowIdParam>;
    const record = workflowStore.get(workflowId);

    if (!record || record.type !== 'coordinator_handover') {
      return res.status(404).json({ error: 'Handover workflow not found' });
    }

    const actorId = getActorId(req);
    record.acknowledgements.push({ userId: actorId, at: nowIso() });
    record.status = 'acknowledged';
    record.updatedAt = nowIso();
    workflowStore.set(workflowId, record);

    logger.info('pilot.handover.acknowledged', { workflowId, actorId });

    return sendWorkflowResponse(
      res,
      record,
      'Handover acknowledged. Coordinator can now mark the handover complete.',
    );
  },
);

router.post(
  '/handover/:workflowId/complete',
  authMiddleware,
  accessControl({ allow: ['coordinator', 'mediator', 'admin'] }),
  validateRequest({ params: workflowIdParam, body: handoverCompleteSchema }),
  (req: Request, res: Response) => {
    const { workflowId } = req.params as z.infer<typeof workflowIdParam>;
    const record = workflowStore.get(workflowId);

    if (!record || record.type !== 'coordinator_handover') {
      return res.status(404).json({ error: 'Handover workflow not found' });
    }

    if (record.status !== 'acknowledged') {
      return res.status(409).json({
        error: 'Handover must be acknowledged before it can be completed',
        status: record.status,
      });
    }

    const body = req.body as z.infer<typeof handoverCompleteSchema>;
    record.status = 'completed';
    record.data = { ...record.data, completedAt: body.completedAt ?? nowIso() };
    record.updatedAt = nowIso();
    workflowStore.set(workflowId, record);

    logger.info('pilot.handover.completed', {
      workflowId,
      actorId: getActorId(req),
    });

    return sendWorkflowResponse(
      res,
      record,
      'Coordinator handover complete. Responsibilities have transferred.',
    );
  },
);

// ---------------------------------------------------------------------------
// 3. Dispute escalation contact workflow (#739)
// ---------------------------------------------------------------------------

const escalationContactSchema = z
  .object({
    role: z.enum(['coordinator', 'mediator', 'admin']),
    displayName: trimmedString(120),
    contactMethod: z.enum(['in_app', 'email']),
    contactHandle: trimmedString(254).optional(),
  })
  .strict();

const escalationRecordSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    disputeReference: trimmedString(128),
    summary: trimmedString(2000),
    escalationContacts: z.array(escalationContactSchema).min(1).max(10),
    participantAcknowledgedSafeguards: z.literal(true),
  })
  .strict()
  .and(noSecretFields);

const escalationAckSchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    acknowledged: z.literal(true),
  })
  .strict()
  .and(noSecretFields);

router.post(
  '/disputes/escalation',
  authMiddleware,
  validateRequest({ body: escalationRecordSchema }),
  (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof escalationRecordSchema>;
    const actorId = getActorId(req);
    const timestamp = nowIso();

    const record: WorkflowRecord = {
      workflowId: body.workflowId,
      type: 'dispute_escalation',
      status: 'escalated',
      createdBy: actorId,
      createdAt: timestamp,
      updatedAt: timestamp,
      data: {
        disputeReference: body.disputeReference,
        summary: body.summary,
        escalationContacts: body.escalationContacts,
        participantAcknowledgedSafeguards: body.participantAcknowledgedSafeguards,
      },
      acknowledgements: [],
    };

    workflowStore.set(record.workflowId, record);
    logger.info('pilot.dispute.escalated', {
      workflowId: record.workflowId,
      actorId,
    });

    return res.status(201).json({
      workflowId: record.workflowId,
      type: record.type,
      status: record.status,
      complete: false,
      message:
        'Escalation contacts recorded. A mediator or coordinator must acknowledge to confirm receipt.',
      updatedAt: record.updatedAt,
    });
  },
);

router.post(
  '/disputes/escalation/:workflowId/acknowledge',
  authMiddleware,
  accessControl({ allow: ['mediator', 'coordinator', 'admin'] }),
  validateRequest({ params: workflowIdParam, body: escalationAckSchema }),
  (req: Request, res: Response) => {
    const { workflowId } = req.params as z.infer<typeof workflowIdParam>;
    const record = workflowStore.get(workflowId);

    if (!record || record.type !== 'dispute_escalation') {
      return res.status(404).json({ error: 'Escalation workflow not found' });
    }

    const actorId = getActorId(req);
    record.acknowledgements.push({ userId: actorId, at: nowIso() });
    record.status = 'acknowledged';
    record.updatedAt = nowIso();
    workflowStore.set(workflowId, record);

    logger.info('pilot.dispute.acknowledged', { workflowId, actorId });

    return sendWorkflowResponse(
      res,
      record,
      'Escalation acknowledged by mediator/coordinator. Dispute escalation workflow is complete.',
    );
  },
);

// ---------------------------------------------------------------------------
// 4. Cooperative payout confirmation survey (#740)
// ---------------------------------------------------------------------------

const payoutSurveySchema = z
  .object({
    workflowId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/),
    payoutReference: trimmedString(128),
    payoutReceived: z.boolean(),
    payoutAmountConfirmed: z.boolean(),
    satisfaction: z.number().int().min(1).max(5),
    comments: trimmedString(2000).optional(),
    followUpRequested: z.boolean().default(false),
  })
  .strict()
  .and(noSecretFields);

router.post(
  '/payout-survey',
  authMiddleware,
  validateRequest({ body: payoutSurveySchema }),
  (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof payoutSurveySchema>;
    const actorId = getActorId(req);
    const timestamp = nowIso();

    const record: WorkflowRecord = {
      workflowId: body.workflowId,
      type: 'payout_confirmation',
      status: 'completed',
      createdBy: actorId,
      createdAt: timestamp,
      updatedAt: timestamp,
      data: {
        payoutReference: body.payoutReference,
        payoutReceived: body.payoutReceived,
        payoutAmountConfirmed: body.payoutAmountConfirmed,
        satisfaction: body.satisfaction,
        comments: body.comments,
        followUpRequested: body.followUpRequested,
      },
      acknowledgements: [],
    };

    workflowStore.set(record.workflowId, record);
    logger.info('pilot.payout_survey.submitted', {
      workflowId: record.workflowId,
      actorId,
      followUpRequested: body.followUpRequested,
    });

    return res.status(201).json({
      workflowId: record.workflowId,
      type: record.type,
      status: record.status,
      complete: true,
      message: body.followUpRequested
        ? 'Payout confirmation submitted. A coordinator will follow up on your request.'
        : 'Payout confirmation submitted. Payout confirmation survey workflow is complete.',
      updatedAt: record.updatedAt,
    });
  },
);

// ---------------------------------------------------------------------------
// Workflow status lookup (shared across all four workflows)
// ---------------------------------------------------------------------------

router.get(
  '/workflows/:workflowId',
  authMiddleware,
  validateRequest({ params: workflowIdParam }),
  (req: Request, res: Response) => {
    const { workflowId } = req.params as z.infer<typeof workflowIdParam>;
    const record = workflowStore.get(workflowId);

    if (!record) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    const actorId = getActorId(req);
    const isOwner = record.createdBy === actorId;
    const isPrivileged = isCoordinatorOrMediator(req);

    if (!isOwner && !isPrivileged) {
      return res.status(403).json({ error: 'Not authorized to view this workflow' });
    }

    return res.status(200).json({
      workflowId: record.workflowId,
      type: record.type,
      status: record.status,
      complete: record.status === 'completed',
      acknowledgements: record.acknowledgements.length,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  },
);

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

router.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('pilot.routes.error', { message: err.message });
  return res.status(500).json({ error: 'Pilot workflow request failed' });
});

export default router;