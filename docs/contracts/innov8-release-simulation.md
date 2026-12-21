# Innov8 Release Simulation Entrypoint

## Overview

Issue #443 adds a read-only simulation entrypoint that previews release amounts and routing before a release is submitted. The simulation performs the same validation and routing calculations as the real release path but never mutates contract state, emits events, or transfers funds.

## Entrypoint

```rust
pub fn simulate_release(
    env: Env,
    escrow_id: u64,
    caller: Address,
    release_amount: i128,
) -> Result<ReleaseSimulation, ContractError>
```

### Parameters

| Name | Type | Description |
| --- | --- | --- |
| `escrow_id` | `u64` | Identifier of the escrow to simulate a release for. |
| `caller` | `Address` | Address that would submit the release. Authorization is checked exactly as in `release`. |
| `release_amount` | `i128` | Amount the caller intends to release. |

### Return value

`ReleaseSimulation` mirrors the routing that `release` would perform:

```rust
pub struct ReleaseSimulation {
    pub escrow_id: u64,
    pub release_amount: i128,
    pub remaining_balance: i128,
    pub routing: Vec<RoutePreview>,
}

pub struct RoutePreview {
    pub recipient: Address,
    pub amount: i128,
    pub kind: RouteKind,
}
```

`routing` lists each recipient and amount in the order the real release would pay them. `remaining_balance` is the escrow balance after the simulated release.

## Behavior

- **Read-only:** the simulation never writes storage, emits events, or invokes token transfers.
- **Authorization parity:** the same authorization rules as `release` apply. An unauthorized caller receives `ContractError::Unauthorized`.
- **Validation parity:** invalid escrow state, insufficient balance, or invalid amounts return the same errors as `release`.
- **Failure states:** errors contain only the error variant and never include caller secrets, private keys, or PII.
- **Reachability:** the entrypoint is exposed alongside `release` in the contract interface and can be called from the existing release workflow before submission.

## Compatibility

- No storage layout changes.
- No new events are emitted by the simulation.
- Existing `release` ABI and behavior are unchanged.

## Testing

Unit tests cover:

- Successful simulation matching the amounts and routing of a subsequent real release.
- Unauthorized caller rejection.
- Insufficient balance and invalid amount validation failures.
- Confirmation that simulation leaves storage and balances unchanged.
