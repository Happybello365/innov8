# Cooperative Wallet Custody Responsibilities

**Audience:** cooperative leaders, wallet signers, finance leads, and the innov8 staff who onboard them.

**Key point:** the cooperative controls its wallet and is solely responsible for its keys. innov8 cannot recover a lost key, reverse a signed transaction, or sign for a cooperative.

## Prerequisites

- A dedicated wallet for the cooperative, not a personal one. See README, [Wallet Setup](../README.md#3-wallet-setup).
- A named signer, a backup custodian, and a finance reviewer approved by the cooperative's leadership.
- A secure offline place for the recovery phrase.

## Who is responsible for what

| Responsibility | Cooperative | innov8 |
| --- | --- | --- |
| Wallet private key and recovery phrase | **Sole custody** | Never requests or holds it |
| Approving and signing deposits, delivery confirmation, and releases | **Yes** | Prepares transactions for signing |
| Naming signers and handling staff changes | **Yes** | Updates the pilot allowlist |
| Reconciling the wallet | **Yes** | Supports investigation |
| Funds in escrow | Acts as buyer or seller | Contract rules apply; the innov8 admin has limited powers, below |
| Contract admin and backend secrets | No access | **Yes**, per [secrets policy](./secrets-policy.md) |

Funds in escrow are held by the contract, not the cooperative's wallet. The contract admin can cancel a funded trade (refunding the buyer), release a delivered trade, and use [clawback](./admin_clawback_function.md) where enabled. Mediators decide disputed splits. Tell members this before they fund a trade.

## Workflow

### Set up

1. Record leadership's approval of the signer, backup custodian, and reviewer.
2. Create the wallet on a trusted device. Write the recovery phrase on paper; do not photograph, email, or store it in the cloud.
3. Seal the backup and store it apart from the device. Log each time it is opened.
4. Confirm the address on screen, then register **only the public address** with the pilot coordinator.
5. Test with a small testnet trade before relying on the wallet.

### Each transaction

1. A second person approves the trade ID, counterparty, amount, and action.
2. The signer checks the network and the same details in the wallet prompt.
3. Reject the prompt if anything differs or was not expected.
4. Record the transaction hash and approver.

This two-person check is a cooperative procedure. innov8 does not enforce it.

### Regularly

- Reconcile weekly using the [reconciliation runbook](./runbooks/cooperative-financial-reconciliation.md).
- Quarterly, confirm the backup is sealed and the custodian list is current.

### When a signer leaves

Anyone who has seen the recovery phrase can keep using it, so changing the device password is not enough.

1. Create a new wallet with new custodians and register its public address.
2. List open trades on the old wallet. Trade parties are fixed on-chain, so keep the old wallet secure until those trades finish.
3. Move free funds to the new wallet and verify receipt.
4. Retire the old wallet once no trades or funds remain.

## Failures and escalation

| Event | Action |
| --- | --- |
| Device lost, backup safe | Restore on a trusted device, move funds to a new wallet, tell the coordinator |
| Recovery phrase and device both lost | Tell the coordinator at once. Wallet funds cannot be recovered; open trades need individual review |
| Signer unavailable | Backup custodian acts with recorded leadership approval |
| Transaction fails or is unclear | Check the hash on an explorer before trying again |

### Suspected compromise

1. Stop signing. From a clean device, move free funds to a new wallet.
2. Contact the innov8 pilot coordinator immediately with the public address, affected trade IDs, and transaction hashes.
3. Record the times and actions taken. Preserve the affected device.
4. Report suspected platform vulnerabilities privately through [SECURITY.md](../SECURITY.md).

**Successful custody** means at least two people know the procedure, no unauthorised person has seen the phrase, and every transaction has an approval record.

## Privacy

- Never share a recovery phrase or private key with anyone, including innov8 staff. Anyone asking for it is attempting fraud.
- Public addresses expose transaction history. Share the link between an address and the cooperative only where needed.
- Keep custodian names and backup locations out of tickets, chat groups, and this repository.
