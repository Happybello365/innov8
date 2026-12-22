# Runbook: Stellar testnet contract smoke suite

**Owner:** Contract team. **Workflow:** `.github/workflows/stellar-testnet-smoke.yml` (daily, 04:30 UTC)

The suite builds `amana_escrow`, deploys a throwaway instance to testnet,
initializes it, and checks its admin, treasury, token, fee, and pause state.
The [nightly lifecycle suite](./nightly-e2e-lifecycle.md) covers trade flows.

It uses no repository secrets. Each run creates a key, funds it with Friendbot,
and deletes it. The network is fixed to testnet, and deployed instances are
never referenced by staging or production.

| Exit | Meaning | Action |
|---|---|---|
| 0 | Passed | None |
| 1 | WASM too large, initialization failed, or a value was wrong | Treat as a contract regression |
| 2 | Setup, funding, deployment, or RPC failure | Check testnet, then re-run |

## Known failure

As of 2026-12-22 the suite fails: the release WASM is 197,513 bytes and the
network limit is 131,072. It is still 160,624 bytes with `opt-level = "z"`,
LTO, and stripped symbols, so the contract itself must shrink or be split
before it can be deployed. Remove this section once that is done.

## Recovery

1. Read the `FAIL[...]` line in the job summary.
2. For exit 2, check <https://status.stellar.org> and re-run the workflow.
   Testnet resets need no action because every run deploys a new instance.
3. For exit 1, re-run once to rule out a dropped transaction. If it fails
   again, find the contract change since the last passing run, then fix or
   revert it. Do not promote the contract until the suite passes.

## Rehearse and roll back

```bash
(cd contracts && cargo build --package amana_escrow --features wasm --release --target wasm32v1-none)
./scripts/stellar-testnet-smoke.sh contracts/target/wasm32v1-none/release/amana_escrow.wasm
```

`npm run test:scripts -- stellar-testnet-smoke` rehearses the failure paths without a network. To roll
back, disable the workflow; it changes no shared state.
