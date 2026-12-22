#!/usr/bin/env bash
# Deploys a throwaway amana_escrow instance to Stellar testnet, initializes it,
# and checks its read-only views (issue #723).
#
# Usage: scripts/stellar-testnet-smoke.sh <amana_escrow.wasm>
#
# The signing key is generated per run, funded by Friendbot, and deleted on
# exit. The network is fixed to testnet and no repository secret is used.
#
# Exit codes: 0 passed, 1 contract check failed, 2 setup or network failure.
set -euo pipefail

WASM="${1:-}"
STELLAR="${STELLAR_BIN:-stellar}"
RETRY_DELAY="${SMOKE_RETRY_DELAY:-10}"
FEE_BPS=100
MAX_WASM_BYTES=131072 # testnet contractMaxSizeBytes

die() { echo "FAIL[$1]: $2 See docs/runbooks/stellar-testnet-smoke.md." >&2; exit "$3"; }

[[ -f "$WASM" ]] || die setup "WASM file not found: '${WASM}'." 2
command -v "$STELLAR" >/dev/null || die setup "Stellar CLI not found." 2

WASM_BYTES="$(wc -c < "$WASM" | tr -d ' ')"
(( WASM_BYTES <= MAX_WASM_BYTES )) ||
  die contract "WASM is $WASM_BYTES bytes; the network limit is $MAX_WASM_BYTES, so it cannot be deployed." 1

CONFIG_DIR="$(mktemp -d)"
trap 'rm -rf "$CONFIG_DIR"' EXIT

cli() { "$STELLAR" "$@" --config-dir "$CONFIG_DIR"; }

# Testnet and Friendbot are flaky; retry setup, never assertions.
retry() {
  local attempt
  for attempt in 1 2 3; do
    "$@" && return 0
    echo "attempt $attempt/3 failed" >&2
    [[ "$attempt" == 3 ]] || sleep "$RETRY_DELAY"
  done
  return 1
}

# Everything after `--` goes to the contract, so --config-dir must come first.
invoke() {
  local send="$1"; shift
  "$STELLAR" contract invoke --config-dir "$CONFIG_DIR" --id "$CONTRACT_ID" \
    --source-account smoke --network testnet --send="$send" -- "$@"
}

check() {
  local name="$1" expected="$2" actual
  actual="$(retry invoke no "$name")" || die network "could not read $name." 2
  actual="${actual//\"/}"
  [[ "$actual" == "$expected" ]] || die contract "$name returned '$actual', expected '$expected'." 1
  echo "ok: $name = $actual"
}

retry cli keys generate smoke --network testnet --fund --overwrite || die network "could not fund the test account." 2
ADMIN="$(cli keys address smoke)" || die setup "could not read the test account address." 2
TOKEN="$(cli contract id asset --asset native --network testnet)" || die setup "could not derive the native asset contract." 2

CONTRACT_ID="$(retry cli contract deploy --wasm "$WASM" --source-account smoke --network testnet)" ||
  die deploy "deployment was rejected." 2
echo "Deployed $CONTRACT_ID"

invoke yes initialize \
  --admin "$ADMIN" --cngn_contract "$TOKEN" --treasury "$ADMIN" \
  --fee_bps "$FEE_BPS" --source_token "$TOKEN" >/dev/null || die contract "initialize failed." 1

check get_admin "$ADMIN"
check get_treasury "$ADMIN"
check get_token_contract "$TOKEN"
check get_fee_bps "$FEE_BPS"
check is_paused false

echo "PASS: testnet contract smoke suite ($CONTRACT_ID)"
