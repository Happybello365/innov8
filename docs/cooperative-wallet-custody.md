# Cooperative wallet custody responsibilities

**Audience:** cooperative leaders, wallet custodians, and pilot coordinators.

**Prerequisites:** a cooperative approved for the pilot, a dedicated device, and at least two trusted officers. For setup steps, see the [testnet pilot wallet guide](../backend/docs/stellar-testnet-pilot-wallet.md).

## Who controls what

innov8 is non-custodial for participant wallets: the cooperative holds its key and signs its own transactions. Deposited funds are held by the escrow contract, not the cooperative wallet. innov8 cannot recover a lost phrase or reverse a signed transaction.

| Responsibility | Cooperative | innov8 team |
|---|---|---|
| Recovery phrase, device, and wallet password | Yes | Never |
| Reviewing and signing cooperative transactions | Yes | Never |
| Reporting the correct public address | Yes | Registers it for the pilot |
| Contract, backend, and platform admin keys | No | Yes |

## Assign roles

| Role | Duties |
|---|---|
| Custodian | Holds the signing device; signs only approved transactions |
| Approver | Checks trade ID, amount, and counterparty before signing |
| Backup holder | Keeps the sealed recovery phrase; does not use it day to day |
| Record keeper | Logs approvals and transaction hashes; reconciles balances |

The custodian and approver should be different people. This is an organisational control: the app does not enforce a second approval. Record named role holders privately, with a deputy for each.

## Workflow

### Set up

1. Create a dedicated cooperative wallet; never reuse a personal one.
2. Write the recovery phrase on paper. Do not photograph, email, or store it in a chat or cloud drive.
3. Seal it in a secure, access-controlled place separate from the device.
4. Have two officers verify the public address, then register it with the pilot coordinator.
5. Test with a small testnet transaction before using the wallet for trades.

### Sign a transaction

1. The approver confirms the trade ID, amount, asset, and counterparty.
2. The custodian checks the site address, wallet network, and transaction details.
3. Sign only if everything matches; otherwise reject.
4. Record the trade ID, approver, date, and transaction hash.
5. Confirm the resulting [trade status](./trade-status-lifecycle.md) before trying again.

### Review and hand over

- Monthly, check the backup seal, role list, device updates, and balance.
- When a custodian leaves, **move to a new wallet** if they could have seen the phrase. Changing a password does not revoke a copied phrase.
- Before moving, finish or resolve open trades: existing trades stay tied to the old address. Keep that wallet accessible until they close, then transfer the balance and register the new address.

## Failures and escalation

| Event | Immediate action |
|---|---|
| Device lost, phrase still secure | Restore on a trusted device, then move funds to a new wallet if the device may be accessible to others. |
| Phrase exposed or unknown transaction seen | Move available funds to a new wallet from a clean device, stop using the old address, and tell the coordinator. |
| Phrase and device both lost | Notify the coordinator and list open trades. The wallet cannot be recovered. |
| Wrong transaction signed | Save the hash and contact the coordinator; do not send a second transaction to compensate. |
| Someone asks for the phrase | Refuse and report it, even if they claim to be innov8 staff. |

Report suspected platform vulnerabilities privately as described in [SECURITY.md](../SECURITY.md). Platform operators should use [incident response](./runbooks/incident-response.md).

## Privacy

- Never share phrases, private keys, passwords, or screenshots containing them.
- Share the public address only with people who need it; it reveals balances and transaction history.
- Keep role lists and approval logs in restricted storage, not in this repository or a public issue.
