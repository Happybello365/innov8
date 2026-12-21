import { Router, Request, Response } from "express";
import { getErrorCatalog } from "../errors/errorCatalog";
import { getSupportedLocales } from "../lib/errorLocalization";

// Pilot incident communication templates (#745).
// Read-only metadata so clients/operators can discover template keys and the
// non-sensitive variables each template expects without hardcoding them.
// Templates must never request secrets or unnecessary personal data.
const PILOT_INCIDENT_TEMPLATES = [
  {
    key: "incident_acknowledged",
    title: "Incident acknowledged",
    audience: "participant",
    requiredVariables: ["incidentId", "acknowledgedAt"],
  },
  {
    key: "incident_under_review",
    title: "Incident under review",
    audience: "participant",
    requiredVariables: ["incidentId", "reviewStartedAt"],
  },
  {
    key: "incident_escalated_to_mediator",
    title: "Incident escalated to mediator",
    audience: "participant",
    requiredVariables: ["incidentId", "escalatedAt"],
  },
  {
    key: "incident_resolved",
    title: "Incident resolved",
    audience: "participant",
    requiredVariables: ["incidentId", "resolvedAt", "resolutionSummary"],
  },
  {
    key: "incident_closed",
    title: "Incident closed",
    audience: "participant",
    requiredVariables: ["incidentId", "closedAt"],
  },
] as const;

// Cohort feedback follow-up action statuses (#746).
// Allowed statuses and the owner roles permitted to transition them.
const PILOT_FOLLOW_UP_STATUSES = [
  { status: "open", ownerRoles: ["coordinator"] },
  { status: "in_progress", ownerRoles: ["coordinator"] },
  { status: "blocked", ownerRoles: ["coordinator", "mediator"] },
  { status: "awaiting_participant", ownerRoles: ["participant"] },
  { status: "completed", ownerRoles: ["coordinator"] },
  { status: "cancelled", ownerRoles: ["coordinator"] },
] as const;

export function createMetaRouter(): Router {
  const router = Router();

  // GET /meta/errors — machine-readable error catalog for clients.
  router.get("/errors", (_req: Request, res: Response) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ errors: getErrorCatalog() });
  });

  // GET /meta/locales — lists locales with translated error messages (#452).
  router.get("/locales", (_req: Request, res: Response) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ locales: getSupportedLocales() });
  });

  // GET /meta/pilot/incident-templates — template keys and required
  // non-sensitive variables for pilot incident communications (#745).
  router.get("/pilot/incident-templates", (_req: Request, res: Response) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ templates: PILOT_INCIDENT_TEMPLATES });
  });

  // GET /meta/pilot/follow-up-statuses — allowed follow-up statuses and
  // owner roles for cohort feedback actions (#746).
  router.get("/pilot/follow-up-statuses", (_req: Request, res: Response) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ statuses: PILOT_FOLLOW_UP_STATUSES });
  });

  return router;
}