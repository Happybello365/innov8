# Worker Queue Saturation Runbook

**Severity:** Warning (1–2 mins to escalate), Critical (immediate page)

**Triggered by:**
- `WorkerQueueSaturationHigh` alert (queue depth > 2× concurrency for 2 min)
- `WorkerQueueSaturationCritical` alert (queue depth > 10,000 jobs)
- `WorkerJobFailureRateHigh` alert (failure rate > 10%)
- `WorkerJobProcessingLagHigh` alert (oldest job waiting > 5 min)

---

## 1. Assess the Situation

```bash
# Check queue depth and status
redis-cli -u "$PROD_REDIS_URL" --raw | grep -i "bull:" | xargs -I {} redis-cli -u "$PROD_REDIS_URL" LLEN {}

# Check active worker pods
kubectl get pods -l app=backend,component=worker -n production -o wide

# Check worker resource usage
kubectl top pods -l app=backend,component=worker -n production --containers

# Get current alert firing
kubectl logs -l app=prometheus -n monitoring --tail=50 | grep WorkerQueue
```

**Decision tree:**
- **Queue depth ≤ 1,000:** Investigate root cause → go to [Diagnosis](#2-diagnosis)
- **Queue depth 1,000–5,000:** Scale workers up → go to [Scale Up](#3-scale-up-workers)
- **Queue depth > 5,000:** Emergency procedure → go to [Emergency Response](#4-emergency-response)

---

## 2. Diagnosis

### Check Job Execution Speed

```bash
# Get slowest job types by average execution time
psql "$PROD_DATABASE_URL" << EOF
SELECT 
  processing_type AS job_type,
  COUNT(*) as count,
  AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration_sec,
  MAX(EXTRACT(EPOCH FROM (completed_at - started_at))) as max_duration_sec
FROM ProcessedEvent
WHERE started_at > NOW() - INTERVAL '1 hour'
  AND completed_at IS NOT NULL
GROUP BY processing_type
ORDER BY avg_duration_sec DESC;
EOF
```

**If avg_duration > 30 sec:** Jobs are slow. Likely causes:
- Slow external API (Stellar RPC, IPFS, Supabase)
- Database query timeouts
- CPU contention on worker pods

### Check External Service Health

```bash
# Stellar RPC latency
time curl -s -X POST https://soroban-mainnet.stellar.org:443 \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":"1","method":"sorobanRpc_getHealth"}' | jq .

# IPFS Gateway latency
time curl -s https://gateway.pinata.cloud/ipfs/QmUNLLsPuL3Qo3JrfFxGvNjdP7K9UL2dyRLJLjYKHKAVf -o /dev/null -w "HTTP %{http_code}\n"

# Supabase API latency
time curl -s https://$SUPABASE_PROJECT.supabase.co/rest/v1/ \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" | head -10

# Database connection pool usage
psql "$PROD_DATABASE_URL" -c "SELECT count(*) FROM pg_stat_activity;"
```

**Diagnosis outcomes:**
- **External service latency > 5 sec:** Page on-call for that service. Increase worker concurrency to compensate. See [Scale Up](#3-scale-up-workers).
- **Database pool exhausted:** Kill idle connections or increase pool size. See [Database Connection Pool](#database-connection-pool).
- **Worker CPU/memory high:** Scale worker replicas. See [Scale Up](#3-scale-up-workers).

---

## 3. Scale Up Workers

### Option A: Increase Concurrency (Fast, No Restart)

```bash
# Check current concurrency
kubectl get deployment worker -n production -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="BULL_CONCURRENCY")].value}'

# Increase concurrency (scale 1 replica = 10 jobs, so 20→40 doubles throughput)
kubectl set env deployment/worker BULL_CONCURRENCY=20 -n production
kubectl rollout status deployment/worker -n production --timeout=2m

# Monitor queue depth (should start declining)
watch -n 5 'redis-cli -u "$PROD_REDIS_URL" LLEN bull:webhook:wait'
```

**Concurrency scaling guide:**
- Conservative: current × 1.5
- Aggressive: current × 2.0 (monitor for OOM)
- Max: 50–100 per replica (depends on job size)

### Option B: Increase Replicas (Slower, But More Sustainable)

```bash
# Check current replicas
kubectl get deployment worker -n production --no-headers | awk '{print $2}'

# Scale up (default is 1–2, scale to 3–5)
kubectl scale deployment worker --replicas=3 -n production

# Wait for new pods to be ready
kubectl wait --for=condition=Ready pod -l app=backend,component=worker -n production --timeout=5m

# Verify new pods are processing jobs
kubectl logs -l app=backend,component=worker -n production -f --max-log-requests=4 | grep -i "processing\|job"
```

**Scaling decision:**
- **If worker CPU < 70% and memory < 80%:** Increase concurrency first (faster)
- **If worker CPU > 80% or memory > 85%:** Increase replicas (more resources needed)

---

## 4. Emergency Response

If queue depth > 10,000 or failure rate > 20%, execute immediately:

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "🚨 EMERGENCY: Worker queue saturation critical"

# 1. Scale workers to max
echo "[1/5] Scaling workers to maximum replicas (5)..."
kubectl scale deployment worker --replicas=5 -n production
kubectl wait --for=condition=Ready pod -l app=backend,component=worker \
  -n production --timeout=10m || {
  echo "⚠️  Not all pods ready, proceeding anyway"
}

# 2. Increase concurrency to max
echo "[2/5] Increasing concurrency to 50..."
kubectl set env deployment/worker BULL_CONCURRENCY=50 -n production

# 3. Check for hung workers and restart
echo "[3/5] Checking for hung workers..."
kubectl top pods -l app=backend,component=worker -n production --containers | \
  awk 'NR>1 && $3==0 {print $1}' | xargs -r kubectl delete pod -n production --grace-period=5

# 4. Purge stale completed jobs (free Redis memory)
echo "[4/5] Purging old completed jobs from Redis..."
redis-cli -u "$PROD_REDIS_URL" --eval /dev/stdin 0 "bull:*:completed" << 'LUASCRIPT'
-- Delete all keys matching pattern passed as argument
local keys = redis.call('keys', ARGV[1])
if #keys == 0 then
  return 0
end
return redis.call('del', unpack(keys))
LUASCRIPT

# 5. Check queue depth
echo "[5/5] Checking queue depth..."
QUEUE_DEPTH=$(redis-cli -u "$PROD_REDIS_URL" LLEN bull:webhook:wait)
echo "Current queue depth: $QUEUE_DEPTH"

if [[ "$QUEUE_DEPTH" -lt 1000 ]]; then
  echo "✅ Queue returned to safe levels"
else
  echo "⚠️  Queue still high ($QUEUE_DEPTH). Check job failures:"
  kubectl logs -l app=backend,component=worker -n production -f --max-log-requests=4 | grep -i "error" | head -20
fi
```

---

## 5. Mitigation Actions

After immediate response, implement lasting fixes:

### A. Identify Slow Jobs

```bash
# Find jobs that consistently exceed 10 sec
psql "$PROD_DATABASE_URL" << EOF
SELECT 
  processing_type,
  AVG(EXTRACT(EPOCH FROM (completed_at - started_at)))::INT as avg_sec,
  COUNT(*) as count
FROM ProcessedEvent
WHERE 
  completed_at > NOW() - INTERVAL '1 hour'
  AND started_at IS NOT NULL
  AND EXTRACT(EPOCH FROM (completed_at - started_at)) > 10
GROUP BY processing_type
ORDER BY avg_sec DESC;
EOF
```

If a job type consistently slow:
1. **Split the job:** Break into smaller async tasks
2. **Batch process:** Combine similar jobs into one operation
3. **Add retry logic:** Skip transient failures, resume later
4. **Cache results:** Avoid redundant computations

### B. Optimize External API Calls

```bash
# Check IPFS gateway performance
for i in {1..10}; do
  time curl -s https://gateway.pinata.cloud/ipfs/QmUNLLsPuL3Qo3JrfFxGvNjdP7K9UL2dyRLJLjYKHKAVf -o /dev/null -w "HTTP %{http_code}\n"
done

# If consistently > 2 sec, switch gateway or batch requests
```

### C. Database Connection Pool

```bash
# Check pool exhaustion
psql "$PROD_DATABASE_URL" << EOF
SELECT 
  count(*) as active_connections,
  max_conn,
  (count(*) * 100 / max_conn)::INT as percent_used
FROM (
  SELECT 
    count(*) as max_conn
  FROM pg_settings
  WHERE name = 'max_connections'
) limits, 
pg_stat_activity;
EOF

# If pool > 80% full, increase in backend deployment:
kubectl set env deployment/backend DATABASE_POOL_SIZE=50 -n production
```

---

## 6. Post-Incident

1. **Monitor for 30 minutes:** Ensure queue stays below 1,000 and failure rate < 1%
2. **Document root cause:** Was it external service latency, slow jobs, or under-provisioning?
3. **File an issue:** Link to this runbook and add to sprint
4. **Update dashboards:** Add new alerts for similar patterns if missing

---

## Escalation

| Condition | Action |
|-----------|--------|
| Queue depth > 10,000 AND cannot scale workers | Page infrastructure team |
| Failure rate > 50% AND queue not declining | Page backend team |
| Redis memory full AND cannot purge | Page DBA |
| Persistent saturation after 1 hour | File incident + postmortem |
