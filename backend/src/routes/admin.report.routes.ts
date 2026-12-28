import { Response, Router } from "express";
import { z } from "zod";
import { TradeStatus, DisputeStatus, StreamStatus } from "@prisma/client";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { validateRequest } from "../middleware/validateRequest";
import { AuthRequest } from "../services/auth.service";
import { adminReportService } from "../services/adminReport.service";
import { createWalletRateLimiter } from "../lib/rateLimit";
import { RATE_LIMIT_CONFIG } from "../config/rateLimit";
import { randomUUID } from "crypto";

const adminRateLimit = createWalletRateLimiter(RATE_LIMIT_CONFIG.admin);

// ─── Validation schemas ───────────────────────────────────────────────────

const reportFilterSchema = z.object({
  tradeStatus: z.array(z.nativeEnum(TradeStatus)).optional(),
  disputeStatus: z.array(z.nativeEnum(DisputeStatus)).optional(),
  streamStatus: z.array(z.nativeEnum(StreamStatus)).optional(),
  createdAfter: z.string().datetime().optional(),
  createdBefore: z.string().datetime().optional(),
  hasDispute: z.boolean().optional(),
  hasStream: z.boolean().optional(),
  buyerAddress: z.string().optional(),
  sellerAddress: z.string().optional(),
});

const savedFilterBodySchema = z.object({
  name: z.string().min(1).max(128),
  filter: reportFilterSchema,
});

const pilotMetricsQuerySchema = z.object({
  createdAfter: z.string().datetime().optional(),
  createdBefore: z.string().datetime().optional(),
});

function parseFilter(raw: z.infer<typeof reportFilterSchema>) {
  return {
    ...raw,
    createdAfter: raw.createdAfter ? new Date(raw.createdAfter) : undefined,
    createdBefore: raw.createdBefore ? new Date(raw.createdBefore) : undefined,
  };
}

// ─── Router ───────────────────────────────────────────────────────────────

export function createAdminReportRouter(): Router {
  const router = Router();

  /**
   * POST /api/admin/reports/query
   *
   * Run an ad-hoc cross-entity report. Accepts a JSON filter body and returns
   * rows that join trades with their optional disputes and streams.
   */
  router.post(
    "/api/admin/reports/query",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    validateRequest({ body: reportFilterSchema }),
    async (req: AuthRequest, res: Response, next) => {
      try {
        const filter = parseFilter(req.body as z.infer<typeof reportFilterSchema>);
        const rows = await adminReportService.query(filter);
        res.status(200).json({ rows, count: rows.length });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /api/admin/reports/saved
   *
   * Save a named filter definition so admins can reuse it later.
   */
  router.post(
    "/api/admin/reports/saved",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    validateRequest({ body: savedFilterBodySchema }),
    (req: AuthRequest, res: Response) => {
      const { name, filter } = req.body as z.infer<typeof savedFilterBodySchema>;
      const id = randomUUID();
      const saved = adminReportService.saveFilter(
        id,
        name,
        parseFilter(filter),
        req.user!.walletAddress,
      );
      res.status(201).json(saved);
    },
  );

  /**
   * GET /api/admin/reports/saved
   *
   * List saved filter definitions (scoped to the requesting admin by default).
   */
  router.get(
    "/api/admin/reports/saved",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    (req: AuthRequest, res: Response) => {
      const all = req.query.all === "true";
      const filters = adminReportService.listSavedFilters(
        all ? undefined : req.user!.walletAddress,
      );
      res.status(200).json({ filters });
    },
  );

  /**
   * POST /api/admin/reports/saved/:id/run
   *
   * Execute a previously saved filter and return matching rows.
   */
  router.post(
    "/api/admin/reports/saved/:id/run",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    async (req: AuthRequest, res: Response, next) => {
      try {
        const saved = adminReportService.getSavedFilter(req.params.id);
        if (!saved) {
          res.status(404).json({ error: "Saved filter not found" });
          return;
        }
        const rows = await adminReportService.query(saved.filter);
        res.status(200).json({ filterId: saved.id, filterName: saved.name, rows, count: rows.length });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/admin/reports/pilot-metrics
   *
   * Aggregate pilot trade completion metrics (completion rate, time-to-completion,
   * and dispute rate). Reuses the existing report query so domain rules stay in
   * one place. Wallet addresses and other PII are intentionally omitted from the
   * response; only aggregate counts and durations are returned.
   */
  router.get(
    "/api/admin/reports/pilot-metrics",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    validateRequest({ query: pilotMetricsQuerySchema }),
    async (req: AuthRequest, res: Response, next) => {
      try {
        const query = req.query as z.infer<typeof pilotMetricsQuerySchema>;
        const rows = await adminReportService.query({
          createdAfter: query.createdAfter ? new Date(query.createdAfter) : undefined,
          createdBefore: query.createdBefore ? new Date(query.createdBefore) : undefined,
        });

        const totalTrades = rows.length;
        const completedTrades = rows.filter(
          (row) => row.trade.status === TradeStatus.COMPLETED,
        );
        const disputedTrades = rows.filter(
          (row) =>
            row.dispute !== null &&
            row.dispute !== undefined &&
            row.dispute.status !== DisputeStatus.RESOLVED,
        );

        const completionDurationsMs = completedTrades
          .map((row) => {
            const createdAt = row.trade.createdAt
              ? new Date(row.trade.createdAt).getTime()
              : NaN;
            const completedAt = row.trade.completedAt
              ? new Date(row.trade.completedAt).getTime()
              : NaN;
            if (Number.isNaN(createdAt) || Number.isNaN(completedAt)) return null;
            const delta = completedAt - createdAt;
            return delta >= 0 ? delta : null;
          })
          .filter((delta): delta is number => delta !== null);

        const averageTimeToCompletionMs =
          completionDurationsMs.length > 0
            ? Math.round(
                completionDurationsMs.reduce((sum, delta) => sum + delta, 0) /
                  completionDurationsMs.length,
              )
            : null;

        res.status(200).json({
          totalTrades,
          completedTrades: completedTrades.length,
          disputedTrades: disputedTrades.length,
          completionRate: totalTrades > 0 ? completedTrades.length / totalTrades : null,
          disputeRate: totalTrades > 0 ? disputedTrades.length / totalTrades : null,
          averageTimeToCompletionMs,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /api/admin/reports/saved/:id
   *
   * Delete a saved filter definition.
   */
  router.delete(
    "/api/admin/reports/saved/:id",
    authMiddleware,
    adminMiddleware,
    adminRateLimit,
    (req: AuthRequest, res: Response) => {
      const deleted = adminReportService.deleteSavedFilter(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Saved filter not found" });
        return;
      }
      res.status(200).json({ deleted: true });
    },
  );

  return router;
}
