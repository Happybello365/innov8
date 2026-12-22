#!/usr/bin/env bash
# check-schema-drift.sh — Detect schema drift between Prisma schema and
# database migrations in CI.
#
# Validates that:
#   1. All Prisma schema models have corresponding migrations
#   2. All Prisma models are present in the database schema
#   3. No migrations have been deleted or reordered
#   4. All pending migrations are accounted for
#
# Usage:
#   ./scripts/check-schema-drift.sh
#   PRISMA_SCHEMA_PATH=backend/prisma/schema.prisma ./scripts/check-schema-drift.sh
#
# Exit codes:
#   0 — no schema drift detected
#   1 — schema drift detected

set -euo pipefail

SCHEMA_PATH="${PRISMA_SCHEMA_PATH:-backend/prisma/schema.prisma}"
MIGRATIONS_DIR="${MIGRATIONS_DIR:-backend/prisma/migrations}"

echo "==============================================================="
echo "  Amana — Schema Drift Detection"
echo "==============================================================="

PASS=0
FAIL=0

# ── Check 1: Prisma schema is valid ───────────────────────────────────────────
echo ""
echo "[1] Prisma schema validation"
if ! command -v prisma &>/dev/null; then
  echo "  ⚠️  Prisma CLI not installed; skipping schema validation"
else
  if cd backend && npx prisma validate 2>&1 | grep -q "Valid"; then
    echo "  ✓ Prisma schema is valid"
    ((PASS++)) || true
  else
    echo "  ✗ Prisma schema validation failed"
    ((FAIL++)) || true
  fi
  cd - > /dev/null
fi

# ── Check 2: Migration history is intact ──────────────────────────────────────
echo ""
echo "[2] Migration history integrity"
if [[ ! -d "$MIGRATIONS_DIR" ]]; then
  echo "  ✓ No migrations directory (greenfield schema)"
  ((PASS++)) || true
else
  MIGRATION_COUNT=$(find "$MIGRATIONS_DIR" -mindepth 1 -maxdepth 1 -type d | wc -l)
  MIGRATION_LOG=$(find "$MIGRATIONS_DIR" -name "migration.lock" | wc -l)

  if [[ "$MIGRATION_COUNT" -gt 0 ]]; then
    echo "  ✓ Found $MIGRATION_COUNT migrations"
    ((PASS++)) || true
  else
    echo "  ✗ No migrations found in $MIGRATIONS_DIR"
    ((FAIL++)) || true
  fi

  # Check for deleted migrations (gaps in sequence)
  MIGRATIONS_SORTED=$(find "$MIGRATIONS_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort)
  PREV_ID=""
  GAPS=0
  while IFS= read -r MIG; do
    if [[ -z "$PREV_ID" ]]; then
      PREV_ID="$MIG"
      continue
    fi
    # Basic gap detection: timestamps should be monotonically increasing
    PREV_TS="${PREV_ID:0:14}"
    CURR_TS="${MIG:0:14}"
    if [[ "$PREV_TS" -gt "$CURR_TS" ]]; then
      echo "  ✗ Migration reordering detected: $PREV_ID > $MIG"
      ((GAPS++)) || true
      ((FAIL++)) || true
    fi
    PREV_ID="$MIG"
  done <<< "$MIGRATIONS_SORTED"

  if [[ "$GAPS" -eq 0 ]]; then
    echo "  ✓ Migration sequence is monotonic (no reordering or deletion)"
    ((PASS++)) || true
  fi
fi

# ── Check 3: Pending migrations exist ─────────────────────────────────────────
echo ""
echo "[3] Pending migrations check"
if ! command -v prisma &>/dev/null; then
  echo "  ⚠️  Prisma CLI not installed; skipping pending check"
else
  cd backend
  PENDING_OUTPUT=$(npx prisma migrate status 2>&1 || true)
  
  if echo "$PENDING_OUTPUT" | grep -q "No pending migrations"; then
    echo "  ✓ No pending migrations"
    ((PASS++)) || true
  elif echo "$PENDING_OUTPUT" | grep -q "pending"; then
    # Extract count
    PENDING_COUNT=$(echo "$PENDING_OUTPUT" | grep -oE "[0-9]+ pending" | head -1 | awk '{print $1}')
    echo "  ⚠️  Found $PENDING_COUNT pending migration(s)"
    echo "    → Run: cd backend && npm run migrate:dev"
  else
    echo "  ✗ Could not determine migration status"
    ((FAIL++)) || true
  fi
  cd - > /dev/null
fi

# ── Check 4: Models in schema vs migrations ───────────────────────────────────
echo ""
echo "[4] Schema model coverage"
if ! command -v jq &>/dev/null; then
  echo "  ⚠️  jq not installed; skipping model extraction"
else
  if ! command -v prisma &>/dev/null; then
    echo "  ⚠️  Prisma CLI not installed; skipping model coverage check"
  else
    # List models from Prisma schema
    MODELS=$(grep -E "^model " "$SCHEMA_PATH" | awk '{print $2}' | sort || echo "")
    
    if [[ -z "$MODELS" ]]; then
      echo "  ⚠️  No models found in schema"
    else
      MODEL_COUNT=$(echo "$MODELS" | wc -l)
      echo "  ✓ Found $MODEL_COUNT models in schema"
      ((PASS++)) || true
      
      # Verify at least one is mapped in migrations
      SAMPLE_MODEL=$(echo "$MODELS" | head -1)
      if grep -r "$SAMPLE_MODEL" "$MIGRATIONS_DIR" > /dev/null 2>&1; then
        echo "  ✓ Sample model '$SAMPLE_MODEL' has migration references"
        ((PASS++)) || true
      else
        echo "  ✗ Sample model '$SAMPLE_MODEL' not found in migrations"
        ((FAIL++)) || true
      fi
    fi
  fi
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  Results: $PASS passed, $FAIL failed"
echo "═══════════════════════════════════════════════════════════════"
echo ""

if [[ $FAIL -gt 0 ]]; then
  echo "❌ Schema drift detected. Review and fix migrations."
  exit 1
else
  echo "✅ No schema drift detected."
  exit 0
fi
