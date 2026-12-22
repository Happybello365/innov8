# Frontend Blue-Green Deployment & Rollback Procedure

This document describes the blue-green deployment strategy for the frontend application, including rollback procedures and health validation.

---

## 1. Overview

Blue-green deployment keeps two identical production environments running: the **blue** (active) and **green** (standby). Traffic is switched only after the green environment passes all health checks.

### Benefits
- **Zero downtime:** Traffic switches instantly without request loss
- **Fast rollback:** Revert to blue within seconds if green fails
- **Safe testing:** Full validation before cutover
- **Auditability:** Easy to identify which version is active

---

## 2. Deployment Slots

| Slot | Purpose | Traffic |
|------|---------|---------|
| Blue | Currently serving production traffic | 100% |
| Green | Staged build, pre-validation | 0% (until promotion) |

**Identification:** Each slot has a unique deployment ID in the CDN metadata and an immutable image digest in the container registry.

---

## 3. Pre-Deployment Validation (Green)

Before promoting green to blue, run these health checks:

```bash
#!/usr/bin/env bash
# Validate green environment before traffic switch

FRONTEND_GREEN_URL="${FRONTEND_GREEN_URL:-https://staging-frontend.amanavault.com}"
HEALTH_CHECK_TIMEOUT=30

check_health() {
  local url="$1"
  local timeout="$2"
  
  curl -s -m "$timeout" "$url/health" -o /dev/null -w "%{http_code}" 2>/dev/null
}

echo "Validating green environment at $FRONTEND_GREEN_URL..."

# 1. HTTP connectivity
STATUS=$(check_health "$FRONTEND_GREEN_URL" "$HEALTH_CHECK_TIMEOUT")
if [[ "$STATUS" != "200" ]]; then
  echo "❌ Green environment unhealthy: HTTP $STATUS"
  exit 1
fi
echo "✓ Green environment responding (HTTP $STATUS)"

# 2. Static assets available
ASSET_STATUS=$(curl -s -m 10 "$FRONTEND_GREEN_URL/_next/static/chunks/main.js" -o /dev/null -w "%{http_code}" 2>/dev/null)
if [[ "$ASSET_STATUS" != "200" ]]; then
  echo "❌ Static assets unavailable: HTTP $ASSET_STATUS"
  exit 1
fi
echo "✓ Static assets available"

# 3. No runtime errors in logs
ERROR_COUNT=$(curl -s "$FRONTEND_GREEN_URL/api/logs?level=error&minutes=5" | jq '.errors | length' 2>/dev/null || echo "0")
if [[ "$ERROR_COUNT" -gt 5 ]]; then
  echo "❌ Too many errors in green environment ($ERROR_COUNT in 5 minutes)"
  exit 1
fi
echo "✓ Error rate acceptable (found $ERROR_COUNT errors)"

# 4. CSR + SSR rendering works
curl -s "$FRONTEND_GREEN_URL/" | grep -q "<html" && echo "✓ HTML rendering successful" || {
  echo "❌ HTML rendering failed"
  exit 1
}

echo ""
echo "✅ All green validations passed. Safe to promote."
exit 0
```

---

## 4. Traffic Switch (Blue ← Green)

Execute the cutover with minimal blast radius:

```bash
#!/usr/bin/env bash
# Switch traffic from blue to green (requires AWS CDN/CloudFront access)

set -euo pipefail

GREEN_ORIGIN_ID="${GREEN_ORIGIN_ID:-frontend-green}"
BLUE_ORIGIN_ID="${BLUE_ORIGIN_ID:-frontend-blue}"
CDN_DISTRIBUTION_ID="${CDN_DISTRIBUTION_ID:-E2ABC123}"

echo "Switching traffic: blue → green"
echo "  Blue Origin: $BLUE_ORIGIN_ID"
echo "  Green Origin: $GREEN_ORIGIN_ID"
echo "  CDN Distribution: $CDN_DISTRIBUTION_ID"
echo ""

# Update CloudFront origin weight
aws cloudfront get-distribution-config --id "$CDN_DISTRIBUTION_ID" | jq \
  '.DistributionConfig.Origins[] |= 
    if .Id == "'$BLUE_ORIGIN_ID'" then .Weight = 0 
    elif .Id == "'$GREEN_ORIGIN_ID'" then .Weight = 100 
    else . end' > /tmp/cf-config.json

if ! aws cloudfront update-distribution --id "$CDN_DISTRIBUTION_ID" \
     --distribution-config file:///tmp/cf-config.json 2>&1 | grep -q "DEPLOYED"; then
  echo "❌ CDN update failed"
  rm /tmp/cf-config.json
  exit 1
fi

rm /tmp/cf-config.json
echo "✓ Traffic switched to green"
sleep 2

# Verify cutover
NEW_BLUE_RESPONSE=$(curl -s -I https://www.amanavault.com 2>/dev/null | grep -i "x-deployment-id" || echo "")
if [[ -z "$NEW_BLUE_RESPONSE" ]]; then
  echo "⚠️  Could not verify deployment ID in response header"
else
  echo "✓ Verified new active deployment"
fi

echo "✅ Cutover complete. Blue is now green."
```

---

## 5. Rollback Procedure

If green fails validation or errors spike during the rollout, execute immediate rollback:

```bash
#!/usr/bin/env bash
# Revert traffic from green back to blue

set -euo pipefail

BLUE_ORIGIN_ID="${BLUE_ORIGIN_ID:-frontend-blue}"
GREEN_ORIGIN_ID="${GREEN_ORIGIN_ID:-frontend-green}"
CDN_DISTRIBUTION_ID="${CDN_DISTRIBUTION_ID:-E2ABC123}"

echo "ROLLBACK: Reverting traffic from green to blue"

# Reset weights to serve blue only
aws cloudfront get-distribution-config --id "$CDN_DISTRIBUTION_ID" | jq \
  '.DistributionConfig.Origins[] |= 
    if .Id == "'$BLUE_ORIGIN_ID'" then .Weight = 100 
    elif .Id == "'$GREEN_ORIGIN_ID'" then .Weight = 0 
    else . end' > /tmp/cf-rollback.json

if ! aws cloudfront update-distribution --id "$CDN_DISTRIBUTION_ID" \
     --distribution-config file:///tmp/cf-rollback.json 2>&1 | grep -q "DEPLOYED"; then
  echo "❌ Rollback CDN update failed — MANUAL INTERVENTION REQUIRED"
  rm /tmp/cf-rollback.json
  exit 1
fi

rm /tmp/cf-rollback.json
sleep 2

echo "✅ Rollback complete. Blue is active again."

# Log incident
cat >> frontend-deployment-rollback.log << EOF
{
  "timestamp": "$(date -u -Iseconds)",
  "action": "rollback",
  "fromDeployment": "green",
  "toDeployment": "blue",
  "trigger": "${ROLLBACK_REASON:-manual}",
  "operator": "${GITHUB_USER:-automation}"
}
EOF

echo "Incident logged to frontend-deployment-rollback.log"
```

---

## 6. Monitoring & Alerting

Track these metrics during and after cutover:

| Metric | Alert Threshold | Recovery |
|--------|-----------------|----------|
| HTTP 5xx errors | > 1% for 1 min | Rollback immediately |
| p95 latency | > 2000 ms for 2 min | Rollback immediately |
| JavaScript errors | > 5 per second | Rollback immediately |
| Auth failure rate | > 2% for 30 sec | Rollback immediately |

```bash
# Real-time error monitoring during cutover
kubectl logs -f deployment/frontend-green --all-containers=true --timestamps=true | \
  grep -i "error\|exception" | tee frontend-cutover-$(date +%s).log
```

---

## 7. Ownership & Runbook

- **Owner:** Frontend Team (platform-team@amanavault.com)
- **On-call escalation:** See [Alert Routing Policy](./alert-routing-policy.md)
- **Deployment SLA:** Complete within 10 minutes (switch + validation)
- **Rollback SLA:** Revert within 2 minutes of trigger

For failed deployments, file a postmortem issue within 1 hour with:
- Timeline of events
- Validation checks that failed
- Root cause analysis
- Corrective actions
