# Runbook: contract deployment dry run

**Owner:** Contracts lead. **Escalation:** Security lead, then platform on-call.

[`contract-deploy-dry-run.yml`](../../.github/workflows/contract-deploy-dry-run.yml)
runs on PRs that touch `contracts/` and on demand. It uses no secrets or signing
keys and never contacts a Stellar network. Locally (needs Rust and
`rustup target add wasm32v1-none`):

```bash
./scripts/contract-deploy-dry-run.sh [--expected-hash <sha256>]
```

## Gates and recovery

| Failure | What to do |
| --- | --- |
| Safety checks | Fix the item named in the log. |
| WASM build | Reproduce locally and fix the compile error. |
| Hash mismatch | **Do not deploy.** Check the commit and toolchain; if they match, escalate to the Security lead. |
| Over 131,072 bytes | The network would reject the upload. Reduce the contract's size; do not raise the limit to get a pass. |
| Upgrade/storage tests | The upgrade may corrupt live state. Fix it before queuing anything. |

A stale `Cargo.lock` is a warning: commit an updated lockfile before relying on
the hash. `--expected-hash` compares the raw build, not one processed by an
optimizer.

## Known state (2026-12-22)

The current contract builds to 197,513 bytes, so the size gate fails. The
lockfile is also stale.

## Rollback

A dry run has nothing to roll back. For a real upgrade, record the digest of the
currently deployed WASM first; rolling back means upgrading to that digest,
subject to the [timelock policy](../TIMELOCK_POLICY.md). See also
[rollback.md](./rollback.md). The dry run does not simulate fees, authorization
or live contract state; rehearse those with
[a local network](../contract-deployment-local-network.md).
