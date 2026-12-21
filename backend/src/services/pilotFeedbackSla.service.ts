import { prisma } from "../lib/db";
import { appLogger } from "../middleware/logger";
import { alertService } from "./alert.service";
import { classifyPilotFeedback } from "./pilotFeedbackClassification";

/**
 * Roles that may own a cohort feedback follow-up action.
 * Kept intentionally small so the tracker never asks for unnecessary personal data.
 */
export const PILOT_ACTION_OWNERS = [
  "COORDINATOR",
  "PARTICIPANT",
  "MEDIATOR",
  "SUPPORT",
] as const;

export type PilotActionOwner = (typeof PILOT_ACTION_OWNERS)[number];

export const PILOT_ACTION_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "BLOCKED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type PilotActionStatus = (typeof PILOT_ACTION_STATUSES)[number];

/**
 * Allowed status transitions for a follow-up action.
 * COMPLETED and CANCELLED are terminal states.
 */
const ALLOWED_ACTION_TRANSITIONS: Record<
  PilotActionStatus,
  PilotActionStatus[]
> = {
  OPEN: ["IN_PROGRESS", "BLOCKED", "COMPLETED", "CANCELLED"],
  IN_PROGRESS: ["BLOCKED", "COMPLETED", "CANCELLED"],
  BLOCKED: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export interface CreateFollowUpActionInput {
  feedbackId: string;
  description: string;
  ownerRole: PilotActionOwner;
  dueDate: Date;
  completionCriteria: string;
  /** Optional linked feedback category; defaults to classifyPilotFeedback output. */
  category?: string;
  /** Actor performing the change, used for authorization checks. */
  actorRole: PilotActionOwner;
}

export interface UpdateFollowUpActionStatusInput {
  actionId: string;
  status: PilotActionStatus;
  actorRole: PilotActionOwner;
  /** Optional note recorded on transition; must not contain secrets or PII. */
  note?: string;
}

export interface FollowUpActionRecord {
  id: string;
  feedbackId: string;
  description: string;
  ownerRole: PilotActionOwner;
  status: PilotActionStatus;
  dueDate: Date;
  completionCriteria: string;
  category: string;
  createdAt: Date;
  completedAt: Date | null;
}

export class PilotActionAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PilotActionAuthorizationError";
  }
}

export class PilotActionTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PilotActionTransitionError";
  }
}

export class PilotActionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PilotActionValidationError";
  }
}

function isPilotActionOwner(value: string): value is PilotActionOwner {
  return (PILOT_ACTION_OWNERS as readonly string[]).includes(value);
}

function isPilotActionStatus(value: string): value is PilotActionStatus {
  return (PILOT_ACTION_STATUSES as readonly string[]).includes(value);
}

/**
 * Only coordinators may create or assign follow-up actions.
 * Participants and mediators can progress actions they own.
 */
function assertCanCreateAction(actorRole: PilotActionOwner): void {
  if (actorRole !== "COORDINATOR") {
    throw new PilotActionAuthorizationError(
      "Only coordinators may create or assign pilot follow-up actions",
    );
  }
}

function assertCanTransitionAction(
  actorRole: PilotActionOwner,
  ownerRole: PilotActionOwner,
): void {
  if (actorRole === "COORDINATOR") {
    return;
  }
  if (actorRole !== ownerRole) {
    throw new PilotActionAuthorizationError(
      "Only the action owner or a coordinator may update this follow-up action",
    );
  }
}

/**
 * Minimal in-memory store used when no persistence layer is wired up.
 * Keeps the tracker usable in tests and pilot dry-runs without leaking PII.
 */
const followUpActionStore = new Map<string, FollowUpActionRecord>();
let followUpActionCounter = 0;

export function resetFollowUpActionStore(): void {
  followUpActionStore.clear();
  followUpActionCounter = 0;
}

/**
 * PilotFeedbackSLAService monitors pilot feedback items for SLA violations.
 *
 * SLA behavior:
 * - Items in OPEN status are checked against the configurable SLA (default: 7 days)
 * - An item is considered "violated" if it has been OPEN longer than the SLA
 * - An alert is dispatched exactly once per violation via slaViolationAlertSentAt tracking
 * - Resolved items never trigger alerts regardless of age
 * - Once an alert has been sent, no duplicate alerts are sent until the item is resolved
 */
export class PilotFeedbackSLAService {
  private readonly slaHours: number;

  constructor(slaHours: number = 7 * 24) {
    // Default: 7 days in hours
    this.slaHours = slaHours;
  }

  /**
   * Scan for open pilot feedback items past SLA and dispatch alerts.
   * Returns count of items alerted.
   */
  async checkSLAViolations(): Promise<{ alerted: number; errors: number }> {
    appLogger.info(
      { slaHours: this.slaHours },
      "Starting pilot feedback SLA check",
    );

    let alerted = 0;
    let errors = 0;

    try {
      // Calculate SLA cutoff: items created before this time are past SLA
      const slaThreshold = new Date(
        Date.now() - this.slaHours * 60 * 60 * 1000,
      );

      appLogger.debug(
        { slaThreshold, slaHours: this.slaHours },
        "SLA threshold calculated",
      );

      // Find items that are:
      // 1. Status = OPEN (not yet resolved)
      // 2. Created before the SLA cutoff
      // 3. Have NOT had an alert sent yet (slaViolationAlertSentAt is null)
      const violatingItems = await prisma.pilotFeedback.findMany({
        where: {
          status: "OPEN",
          createdAt: {
            lt: slaThreshold,
          },
          slaViolationAlertSentAt: null, // Alert not yet sent for this violation
        },
        select: {
          id: true,
          title: true,
          content: true,
          submittedBy: true,
          createdAt: true,
        },
      });

      appLogger.info(
        { count: violatingItems.length },
        "Found pilot feedback items past SLA",
      );

      // For each violating item, send an alert and mark as alerted
      for (const item of violatingItems) {
        try {
          const ageHours = Math.floor(
            (Date.now() - item.createdAt.getTime()) / (60 * 60 * 1000),
          );

          const message = `Pilot feedback item "${item.title}" (ID: ${item.id}) has been open for ${ageHours} hours, exceeding the ${this.slaHours}-hour SLA.`;

          await alertService.dispatch(
            "pilot_feedback_sla_violation",
            message,
            {
              feedbackId: item.id,
              title: item.title,
              submittedBy: item.submittedBy,
              ageHours,
              slaHours: this.slaHours,
              classification: classifyPilotFeedback({
                title: item.title,
                content: item.content,
              }),
            },
          );

          // Mark this item as having had an alert sent
          await prisma.pilotFeedback.update({
            where: { id: item.id },
            data: {
              slaViolationAlertSentAt: new Date(),
            },
          });

          alerted++;

          appLogger.info(
            { feedbackId: item.id, ageHours },
            "SLA violation alert dispatched",
          );
        } catch (err) {
          errors++;
          appLogger.error(
            { feedbackId: item.id, error: err },
            "Failed to process SLA violation",
          );
        }
      }

      appLogger.info(
        { alerted, errors, total: violatingItems.length },
        "Pilot feedback SLA check completed",
      );

      return { alerted, errors };
    } catch (err) {
      appLogger.error(
        { error: err },
        "Pilot feedback SLA check failed",
      );
      throw err;
    }
  }

  /**
   * Create a follow-up action for a pilot feedback item.
   * Reuses classifyPilotFeedback for categorization and never stores secrets or PII.
   */
  async createFollowUpAction(
    input: CreateFollowUpActionInput,
  ): Promise<FollowUpActionRecord> {
    if (!isPilotActionOwner(input.actorRole)) {
      throw new PilotActionValidationError("Unknown actor role");
    }
    assertCanCreateAction(input.actorRole);

    if (!isPilotActionOwner(input.ownerRole)) {
      throw new PilotActionValidationError("Unknown owner role");
    }
    if (!input.description || input.description.trim().length === 0) {
      throw new PilotActionValidationError("Action description is required");
    }
    if (
      !input.completionCriteria ||
      input.completionCriteria.trim().length === 0
    ) {
      throw new PilotActionValidationError("Completion criteria is required");
    }
    if (!(input.dueDate instanceof Date) || Number.isNaN(input.dueDate.getTime())) {
      throw new PilotActionValidationError("A valid due date is required");
    }

    const feedback = await prisma.pilotFeedback.findUnique({
      where: { id: input.feedbackId },
      select: { id: true, title: true, content: true },
    });
    if (!feedback) {
      throw new PilotActionValidationError("Feedback item not found");
    }

    const category =
      input.category ??
      classifyPilotFeedback({
        title: feedback.title,
        content: feedback.content,
      });

    followUpActionCounter += 1;
    const record: FollowUpActionRecord = {
      id: `pfa_${followUpActionCounter}`,
      feedbackId: feedback.id,
      description: input.description.trim(),
      ownerRole: input.ownerRole,
      status: "OPEN",
      dueDate: input.dueDate,
      completionCriteria: input.completionCriteria.trim(),
      category,
      createdAt: new Date(),
      completedAt: null,
    };

    followUpActionStore.set(record.id, record);

    appLogger.info(
      {
        actionId: record.id,
        feedbackId: record.feedbackId,
        ownerRole: record.ownerRole,
        category: record.category,
      },
      "Pilot follow-up action created",
    );

    return record;
  }

  /**
   * Transition a follow-up action to a new status, enforcing allowed transitions
   * and authorization. Dispatches a status notification through the alert service.
   */
  async updateFollowUpActionStatus(
    input: UpdateFollowUpActionStatusInput,
  ): Promise<FollowUpActionRecord> {
    if (!isPilotActionOwner(input.actorRole)) {
      throw new PilotActionValidationError("Unknown actor role");
    }
    if (!isPilotActionStatus(input.status)) {
      throw new PilotActionValidationError("Unknown action status");
    }

    const record = followUpActionStore.get(input.actionId);
    if (!record) {
      throw new PilotActionValidationError("Follow-up action not found");
    }

    assertCanTransitionAction(input.actorRole, record.ownerRole);

    const allowed = ALLOWED_ACTION_TRANSITIONS[record.status];
    if (!allowed.includes(input.status)) {
      throw new PilotActionTransitionError(
        `Cannot transition action from ${record.status} to ${input.status}`,
      );
    }

    const updated: FollowUpActionRecord = {
      ...record,
      status: input.status,
      completedAt: input.status === "COMPLETED" ? new Date() : record.completedAt,
    };
    followUpActionStore.set(updated.id, updated);

    await alertService.dispatch(
      "pilot_follow_up_action_status",
      `Pilot follow-up action ${updated.id} moved to ${updated.status}`,
      {
        actionId: updated.id,
        feedbackId: updated.feedbackId,
        ownerRole: updated.ownerRole,
        status: updated.status,
        category: updated.category,
      },
    );

    appLogger.info(
      {
        actionId: updated.id,
        status: updated.status,
        actorRole: input.actorRole,
      },
      "Pilot follow-up action status updated",
    );

    return updated;
  }

  /**
   * Mark a follow-up action complete. Completion requires the action to be
   * in a non-terminal state and is the point at which the workflow is complete.
   */
  async completeFollowUpAction(
    actionId: string,
    actorRole: PilotActionOwner,
  ): Promise<FollowUpActionRecord> {
    return this.updateFollowUpActionStatus({
      actionId,
      status: "COMPLETED",
      actorRole,
    });
  }

  /**
   * Dispatch reminders for follow-up actions that are past due and not terminal.
   * Returns count of reminders dispatched.
   */
  async sendFollowUpReminders(now: Date = new Date()): Promise<{ reminded: number }> {
    let reminded = 0;
    for (const record of followUpActionStore.values()) {
      if (record.status === "COMPLETED" || record.status === "CANCELLED") {
        continue;
      }
      if (record.dueDate.getTime() >= now.getTime()) {
        continue;
      }
      await alertService.dispatch(
        "pilot_follow_up_action_reminder",
        `Pilot follow-up action ${record.id} is past due`,
        {
          actionId: record.id,
          feedbackId: record.feedbackId,
          ownerRole: record.ownerRole,
          status: record.status,
          category: record.category,
        },
      );
      reminded += 1;
    }
    return { reminded };
  }
}

export const pilotFeedbackSlaService = new PilotFeedbackSLAService();
