# Production Secrets Rotation Evidence Capture

This document describes the procedure for capturing and auditing evidence during production secrets rotation, ensuring compliance with security policies and providing a complete audit trail for incident recovery.

---

## 1. Rotation Evidence Requirements

Every production secrets rotation must capture the following evidence:

| Evidence | Owner | Timing | Storage |
|----------|-------|--------|---------|
| Pre-rotation health check | On-call | Before rotation | Incident ticket |
| Secret metadata (name, type, age) | On-call | At rotation | `production-secrets-rotation-log.jsonl` |
| Kubernetes rollout status | On-call | During rotation | Incident ticket |
| Post-rotation validation results | On-call | After rotation | Incident ticket |
| Rollback trigger/reason (if applicable) | On-call | On failure | Postmortem |

---

## 2. Pre-Rotation Health Check

Before initiating any production rotation, verify system stability:

```bash
# Check API availability
curl -s -o /dev/null -w "%{http_code}" https://api.amanavault.com/health

# Check database connectivity
psql "$PROD_DATABASE_URL" -c "SELECT 1" -q

# Check Redis connectivity
redis-cli -u "$PROD_REDIS_URL" PING

# Check Stellar RPC latency
curl -X POST https://soroban-mainnet.stellar.org:443 \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":"health-check","method":"sorobanRpc_getHealth"}' \
  -w "\nLatency: %{time_total}s\n"
```

**Success criteria:** All endpoints respond within normal latency bands (< 500ms). If any check fails, postpone rotation and escalate.

---

## 3. Capturing Rotation Metadata

At the moment rotation is authorized, record:

```bash
# Capture secret metadata
cat >> production-secrets-rotation-log.jsonl << EOF
{
  "rotationId": "$(uuidgen)",
  "timestamp": "$(date -u -Iseconds)",
  "secretName": "ADMIN_SECRET_KEY",
  "secretType": "stellar-signing-key",
  "owner": "platform-team",
  "trigger": "scheduled",
  "previousKeyPublic": "$PREVIOUS_KEY_PUBLIC",
  "newKeyPublic": "$NEW_KEY_PUBLIC",
  "environment": "production",
  "approver": "$GITHUB_USER",
  "approvalTicket": "#$GITHUB_ISSUE"
}
EOF
```

Commit this log entry for audit:

```bash
git add production-secrets-rotation-log.jsonl
git commit -m "docs: secrets rotation evidence — $(date +%Y-%m-%d) ADMIN_SECRET_KEY"
```

---

## 4. Capturing Rollout Status

During Kubernetes deployment rolling update:

```bash
# Monitor rollout progress
kubectl rollout restart deployment/backend -n production
kubectl rollout status deployment/backend -n production --timeout=5m

# Capture rollout logs for audit
kubectl logs -f deployment/backend -n production --all-containers=true \
  --timestamps=true > rollout-$(date +%Y%m%d-%H%M%S).log &

# Wait for completion
kubectl wait --for=condition=Progressing=True \
  deployment/backend -n production --timeout=5m
```

---

## 5. Post-Rotation Validation

After rollout completes, validate the new secret is in use:

```bash
# Health endpoint should report healthy admin key
curl -s https://api.amanavault.com/health | jq '.checks.adminSigningKey.status'

# Verify no signing errors in logs
kubectl logs -l app=backend -n production --since=5m | \
  grep -i "invalid.*key\|signing.*error" && {
    echo "ROTATION FAILED: Signing errors detected"
    exit 1
  }

# Record validation success
cat >> production-secrets-rotation-log.jsonl << EOF
{
  "rotationId": "$(jq -r '.rotationId' <<< "$(tail -1 production-secrets-rotation-log.jsonl)")",
  "phase": "validation",
  "timestamp": "$(date -u -Iseconds)",
  "status": "success",
  "healthCheckStatus": "up",
  "signingKeyValid": true
}
EOF
```

---

## 6. Recovery & Rollback

If validation fails, immediately:

```bash
# Record rollback event
cat >> production-secrets-rotation-log.jsonl << EOF
{
  "rotationId": "...",
  "phase": "rollback",
  "timestamp": "$(date -u -Iseconds)",
  "reason": "$FAILURE_REASON",
  "status": "initiated"
}
EOF

# Execute rollback
kubectl rollout undo deployment/backend -n production
kubectl rollout status deployment/backend -n production --timeout=5m

# Re-validate with previous key
curl -s https://api.amanavault.com/health | jq '.checks.adminSigningKey.status'

# Record rollback completion
cat >> production-secrets-rotation-log.jsonl << EOF
{
  "rotationId": "...",
  "phase": "rollback",
  "timestamp": "$(date -u -Iseconds)",
  "status": "complete",
  "healthCheckStatus": "up"
}
EOF
```

---

## 7. Audit & Compliance

The `production-secrets-rotation-log.jsonl` file serves as the authoritative audit trail:

```bash
# Query all rotations for a secret
jq 'select(.secretName == "ADMIN_SECRET_KEY")' \
  production-secrets-rotation-log.jsonl

# Check rotation frequency (must be <= 90 days)
jq -s 'group_by(.secretName) | .[] | 
  {secret: .[0].secretName, rotations: length, oldest: .[(-1)].timestamp}' \
  production-secrets-rotation-log.jsonl

# Identify failed rotations requiring postmortem
jq 'select(.phase == "rollback" and .status == "complete")' \
  production-secrets-rotation-log.jsonl
```

---

## 8. Ownership & SLA

- **Owner:** Platform Team (security-oncall@amanavault.com)
- **Rotation window:** Every 90 days (scheduled), immediately on suspected compromise
- **Validation SLA:** Must complete within 15 minutes of rollout start
- **Rollback SLA:** Must complete within 5 minutes of rollback trigger

For failed rotations, open a postmortem issue within 1 hour and document:
- Root cause
- Impact duration
- Corrective actions
- Prevent-similar measures
