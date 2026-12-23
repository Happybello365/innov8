# Cooperative membership and role model

Who may do what when a cooperative trades on innov8, and how to manage changes
in membership.

**Audience:** cooperative leaders, pilot coordinators, mediators, and platform
operators.

**Prerequisites**

- The cooperative meets the pilot eligibility rules in the
  [README onboarding guide](../README.md).
- It has a dedicated wallet that is not anyone's personal wallet.
- It keeps its own membership roster outside innov8.

## The model in one paragraph

innov8 has **no cooperative or member record**. The platform recognizes wallet
addresses. A cooperative takes part as one wallet acting as buyer or seller, and
whoever controls that wallet acts for the whole cooperative. Membership,
internal approvals, and sharing out proceeds are the cooperative's own
responsibility.

## Cooperative roles (agreed internally, not enforced)

| Role | Responsibility |
| --- | --- |
| Member | Supplies or buys goods; no platform access is needed |
| Pilot coordinator | Prepares trades, tracks status, contacts support |
| Wallet custodian | Signs transactions after the required approval |
| Approver | Confirms terms before the custodian signs |
| Records keeper | Maintains the roster and each member's share of a trade |

Keep the approver and the custodian separate where possible. The platform cannot
tell them apart, so a written approval record is the only control.

## Platform roles (enforced)

| Role | How it is granted | What it may do |
| --- | --- | --- |
| Buyer | Named when the trade is created | Fund, confirm delivery, release, dispute, cancel |
| Seller | Named when the trade is created | Submit manifest, refund, dispute, cancel |
| Mediator (contract) | Admin calls `add_mediator` | Resolve disputes; vote where [quorum](./mediator-quorum.md) applies |
| Guardian (contract) | Admin calls `add_guardian` | Pause and unpause |
| Contract admin | Set at `initialize`; moved with `propose_admin` and `accept_admin` | Configuration, upgrades, clawback, release |
| Backend mediator/admin | Address listed in `ADMIN_STELLAR_PUBKEYS` | Mediator and admin API routes |

- Contract and backend roles are separate. A mediator normally needs both, and
  removal must also be done in both.
- `ADMIN_STELLAR_PUBKEYS` grants mediator **and** admin access together. Do not
  add a cooperative's wallet to it. See
  [admin operations](./admin-operations.md).
- A member or officer of a cooperative must not mediate its trades. The software
  does not detect this conflict; the mediator must decline.

## Workflow

### Join

1. Confirm eligibility and name the people filling each cooperative role.
2. Create and back up the wallet using the
   [wallet guide](../backend/docs/stellar-testnet-pilot-wallet.md).
3. Register only the public address with the pilot coordinator.
4. Complete a small testnet trade before using larger amounts.

### Trade

1. The coordinator collects members' commitments off-platform.
2. The approver confirms price, quantity, loss ratio, and stages. See the
   [offer and counteroffer workflow](./buyer-offer-counteroffer-workflow.md).
3. The custodian checks that the transaction matches, then signs.
4. On settlement, proceeds arrive in the cooperative wallet. The records keeper
   shares them out using the agreed records.

### Change members or officers

- **Member joins or leaves:** update the private roster and settle any share in
  open trades. No platform change is needed.
- **Coordinator or approver changes:** record the handover and tell the innov8
  contact.
- **Custodian changes:** treat the old wallet as exposed. Create a new wallet,
  use it for new trades, and finish open trades from the old one. **A trade's
  buyer and seller addresses cannot be changed.**

## Failure and escalation

| Situation | Action |
| --- | --- |
| Wallet key lost | Open trades cannot be signed for. Escalate at once with the trade IDs |
| Wallet key exposed | Move uncommitted funds to a new wallet and report per [SECURITY.md](../SECURITY.md) |
| Signed without approval | Before funding, cancel. After funding, ask the other party to cancel too, or open a dispute |
| Members disagree about shares | Resolve under the cooperative's own rules; mediators decide only between buyer and seller |
| `403` from an API route | The signed-in wallet lacks that role; do not share another wallet to get around it |

Use the [ownership map](../README.md#architecture-ownership-map) for escalation contacts by role.

## Privacy

- Never submit the member roster, ID numbers, or phone numbers to innov8 or to
  the repository.
- A cooperative wallet's trades and balances are publicly visible on Stellar.
  Tell members this before they join.
- Share member-level records only with those who need them.
- Nobody, including innov8 staff, should ever ask for a recovery phrase.
