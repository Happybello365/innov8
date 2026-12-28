# Runbook: API latency SLO (S2)

**Owner:** Backend team. **Dashboard:** `infra/grafana/dashboards/api-latency-slo.json`

S2 requires 95% of API requests to finish within 1000 ms over 28 days
([slo.md](../slo.md)). The dashboard uses the existing S2 recording rules and
adds no metrics, alerts, or credentials.

## Triage

1. **Current p95** above 1000 ms: the problem is happening now. Check
   **Slowest routes** to see whether one route or all routes are affected.
2. One route: look for a recent change or slow query
   ([query-performance-review.md](../query-performance-review.md)).
3. All routes: check database saturation and RPC latency on Golden Signals,
   then [db-pool-observability.md](./db-pool-observability.md).
4. If latency rose at a deploy marker, follow [rollback.md](./rollback.md) and
   redeploy the previous image digest.
5. Confirm p95 is below 1000 ms and the 1h burn rate is below 1. The 28-day
   panels recover slowly; that is expected.

No data means the backend is not being scraped, not that latency is healthy.
For budget policy and alerts, see [slo-burn.md](./slo-burn.md).

## Rehearse and roll back

`npm run test:scripts -- api-latency-slo` checks that every S2 series on the dashboard is
recorded. In staging, load the dashboard and confirm each panel has data.
To roll back, revert the JSON file; Grafana's file provider reloads it.
