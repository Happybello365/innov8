# Trade storage migration

Runbook for moving existing trades into the current storage layout.

**Audience:** the contract admin and release engineers.

## Background

Trades were once stored as a bare `TradeV0` struct. They are now stored in the
versioned `TradeData::V0` envelope. Current code reads only the envelope, so any
other call on a bare record fails until the record is migrated.

`claim_expiry_refund` was left on the bare layout when the envelope was added.
It therefore failed on every enveloped trade. It now uses the envelope too.

## `migrate_trade(trade_id) -> bool`

| Case | Result |
| --- | --- |
| Bare record | Rewritten as `TradeData::V0`; returns `true` |
| Already enveloped | Nothing written; returns `false` |
| Trade does not exist | Reverts with `Trade not found` |
| Stored ID differs, amount not positive, or loss ratios do not total 10,000 | Reverts; storage unchanged |
| Any other layout | Reverts; storage unchanged |

- Only the contract admin may call it.
- It works while the contract is paused.
- It copies every field unchanged and moves no funds.
- It appends a `migrated` entry to the trade's on-chain history. It emits no new
  contract event, so indexers need no change.
- `CURRENT_SCHEMA_VERSION` stays at `1` and no `DataKey` changes: the target
  layout is the one the contract already writes.

## Procedure

1. Rehearse on testnet. Follow the [safe upgrade guide](./safe-upgrade-guide.md).
2. Pause the contract, then execute the upgrade.
3. List trade IDs from the backend `Trade.tradeId` column or from past `TRDCRT`
   events. IDs are not sequential, so they cannot be guessed by counting.
   Simulate `get_trade(id)` for each. IDs that fail are candidates.
4. Call `migrate_trade(id)` for each candidate, one transaction per trade.
5. Confirm `get_trade(id)` now succeeds and matches the record from before.
6. Unpause.

If a run is interrupted, start again; migrated trades return `false`.
Archived entries must be restored before they can be migrated.

If a call reverts for any reason other than `Trade not found`, do not edit the
record. Escalate to the contracts lead with the trade ID and error only.

**Rollback:** code that predates the envelope cannot read migrated trades. Do
not roll back to it after migrating.

## Tests

```bash
cd contracts/amana_escrow
cargo test --test trade_migration_tests
```
