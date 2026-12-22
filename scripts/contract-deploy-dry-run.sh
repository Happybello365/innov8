#!/usr/bin/env bash
# contract-deploy-dry-run.sh — rehearse a contract deployment without a network,
# a signing key, or any on-chain effect.
#
# Usage: ./scripts/contract-deploy-dry-run.sh [--expected-hash SHA256] [--max-bytes N]
#
# Exit codes: 0 ready; 1 a gate failed (do not deploy); 2 bad usage.
# Runbook: docs/runbooks/contract-deploy-dry-run.md
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
expected=""
max_bytes=131072 # Soroban network limit for a contract's WASM (128 KiB)

fail() {
  echo "::error title=Contract dry run failed::$1"
  [[ -z "${GITHUB_STEP_SUMMARY:-}" ]] || printf '### Contract dry run: FAILED\n\n%s\n\nDo not deploy. See docs/runbooks/contract-deploy-dry-run.md.\n' "$1" >> "$GITHUB_STEP_SUMMARY"
  exit 1
}
usage() { echo "$1" >&2; exit 2; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --expected-hash) [[ $# -ge 2 ]] || usage "--expected-hash needs a value"; expected="${2#0x}"; shift 2 ;;
    --max-bytes)     [[ $# -ge 2 ]] || usage "--max-bytes needs a value"; max_bytes="$2"; shift 2 ;;
    *) usage "Unknown option: $1" ;;
  esac
done
[[ -z "$expected" || "$expected" =~ ^[a-f0-9]{64}$ ]] || usage "--expected-hash must be 64 lowercase hex characters"
[[ "$max_bytes" =~ ^[1-9][0-9]*$ ]] || usage "--max-bytes must be a positive integer"

# Build a copy so a stale Cargo.lock is reported, never rewritten in the checkout.
work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT
mkdir "$work/contracts"
tar -C "$root/contracts" --exclude=target -cf - . | tar -C "$work/contracts" -xf -
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/contracts/target/dry-run}"
wasm="$CARGO_TARGET_DIR/wasm32v1-none/release/amana_escrow.wasm"

echo "→ Deployment safety checks"
bash "$root/scripts/check-contract-deployment-safety.sh" || fail "Deployment safety checks failed."

cd "$work/contracts/amana_escrow"
echo "→ Release WASM build"
cargo build --target wasm32v1-none --release --features wasm || fail "Release WASM build failed."
[[ -s "$wasm" ]] || fail "The build produced no WASM artifact."

cmp -s "$root/contracts/Cargo.lock" "$work/contracts/Cargo.lock" \
  || echo "::warning title=Stale Cargo.lock::contracts/Cargo.lock does not match the manifests, so this hash may not be reproducible."

digest="$(sha256sum "$wasm" | cut -d' ' -f1)"
bytes="$(wc -c < "$wasm" | tr -d ' ')"
echo "WASM sha256:$digest ($bytes bytes, limit $max_bytes)"

[[ -z "$expected" || "$digest" == "$expected" ]] || fail "WASM hash mismatch: expected $expected, built $digest."
(( bytes <= max_bytes )) || fail "WASM is $bytes bytes, over the $max_bytes-byte network limit (sha256:$digest)."

echo "→ Upgrade and storage compatibility tests"
cargo test --test upgrade_tests --test storage_golden_tests || fail "Upgrade or storage compatibility tests failed."

[[ -z "${GITHUB_STEP_SUMMARY:-}" ]] || printf '### Contract dry run: PASSED\n\n- Digest: sha256:%s\n- Size: %s bytes\n- Nothing was deployed.\n' "$digest" "$bytes" >> "$GITHUB_STEP_SUMMARY"
echo "✓ Dry run passed. Nothing was deployed."
