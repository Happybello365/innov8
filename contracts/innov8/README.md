# innov8 Contracts

Soroban smart contracts powering the innov8 agricultural escrow platform.

## Contracts

- **escrow** — Core escrow lifecycle: creation, funding, milestone release, disputes, and refunds.
- **registry** — Participant and asset registration.

## Release Simulation Entrypoint

Before submitting a release transaction, callers can preview the exact release amounts and routing without mutating state.

### `simulate_release`

```rust
pub fn simulate_release(
    env: Env,
    escrow_id: u64,
    milestone_id: u32,
) -> ReleaseSimulation
```

- **Read-only**: performs no storage writes and emits no events. Safe to call from any client, including off-chain tooling and the frontend confirmation screen.
- **Authorization**: requires the same caller authorization as `release_milestone` so that unauthorized callers cannot probe payout routing. Authorization failures return the standard contract error and never include addresses or amounts in error payloads.
- **Routing**: returns the ordered list of `(recipient, amount)` transfers that `release_milestone` would execute, including platform fees and any split recipients, using the same rounding and fee logic as the real release path.
- **Failure states**: returns the same validation errors as `release_milestone` (unknown escrow, unknown milestone, milestone not releasable, insufficient escrow balance) without leaking secrets or PII.

### Usage

```rust
let preview = client.simulate_release(&escrow_id, &milestone_id);
// preview.total_amount, preview.fee_amount, preview.transfers
client.release_milestone(&escrow_id, &milestone_id);
```

The simulation shares its calculation helper with `release_milestone`, so previewed amounts always match the submitted transaction. ABI, storage layout, and event compatibility are unchanged; `simulate_release` is an additive entrypoint.

## Development

```bash
cargo test -p innov8-contracts
```

See the repository README for full setup instructions.
