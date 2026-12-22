# Buyer and Farmer Cancellation Policy

**Audience:** buyers, farmers (sellers), support staff and admins operating the pilot, plus contributors changing cancellation code.

**Prerequisites:** a connected wallet (see the wallet section of the [README](../README.md)) and the trade lifecycle in [`innov8_contract_overview.md`](./innov8_contract_overview.md). Behaviour below is implemented in [`contracts/amana_escrow/src/lib.rs`](../contracts/amana_escrow/src/lib.rs) (`cancel_trade`, `cancel_by_buyer`, `refund`, `claim_expiry_refund`, `execute_cancellation`).

## 1. Policy summary

| Trade status | Who can cancel | How | Funds |
|---|---|---|---|
| `Created` (not funded) | Buyer, farmer, or admin | `cancel_trade` (or `cancel_by_buyer` for the buyer) | Nothing to refund. |
| `Funded` | Buyer **and** farmer together | Each calls `cancel_trade`; executes on the second request | Full amount refunded to buyer. |
| `Funded` | Admin alone | `cancel_trade` as admin | Full amount refunded to buyer. |
| `Funded` or `Delivered` | Farmer alone | `refund` | Full amount refunded to buyer. |
| `Funded`, past `expires_at` | Buyer or farmer | `claim_expiry_refund` | Full amount refunded to buyer. |
| `Disputed` | Nobody | — | Resolved by a mediator (see [`settlement-calculation-worked-examples.md`](./settlement-calculation-worked-examples.md)). |
| `Completed` / `Cancelled` | Nobody | — | Terminal. |

No platform fee is charged on any cancellation or refund.

## 2. Workflows

### 2.1 Buyer cancels before paying
1. Buyer opens the trade and selects **Cancel**.
2. The contract checks the trade is `Created`, sets it to `Cancelled`, and emits `TradeCancelledByBuyerEvent`.

### 2.2 Mutual cancellation after funding
1. Either party requests cancellation; the request is stored as `CancelRequest(trade_id) = (buyer, seller)` flags and the trade stays `Funded`.
2. When the other party also requests, the full escrow is refunded to the buyer, the trade becomes `Cancelled`, and `TradeCancelledEvent` is emitted.
3. A one-sided request does **not** expire automatically; if the counterparty does not respond, use the expiry refund (2.4) or open a dispute.

### 2.3 Farmer cannot fulfil
The farmer calls `refund` while the trade is `Funded` or `Delivered`. The buyer receives the full amount; no dispute is needed.

### 2.4 Expired trade
Once `expires_at` passes on a `Funded` trade, either party may call `claim_expiry_refund`. The backend sweeper may also drive this automatically and records `expiredAt`.

## 3. Failure cases

| Error | Cause | Action |
|---|---|---|
| `Unauthorized caller` | Caller is not buyer, farmer or admin. | Use the correct wallet. |
| `Cannot cancel trade in current status` | Trade is `Delivered`, `Disputed` or terminal. | Farmer may `refund`; otherwise open a dispute. |
| `Trade must be in Created status` | `cancel_by_buyer` after funding. | Use mutual cancellation. |
| `Trade has not yet expired` | Expiry claimed early. | Wait until `expires_at`. |
| Contract paused | Guardian paused the contract. | Wait; see [`admin-operations.md`](./admin-operations.md). |

## 4. Escalation

- Counterparty unresponsive and no expiry set → open a dispute.
- Refund transaction failed or not visible → support checks the tx hash via the Stellar tx status route, then escalates per [`runbooks/incident-response.md`](./runbooks/incident-response.md).
- Admin-forced cancellation must be recorded in `AdminActionAudit` with a reason.

## 5. Privacy

Cancellation reasons collected by support stay off-chain. Do not put personal details in on-chain memos or public issue threads; reference the `trade_id`.

## 6. Configuration

| Setting | Where | Effect |
|---|---|---|
| `expiresAt` | Set at trade creation | Enables expiry refunds and sweeper cancellation. |
| Pause flags | Guardian (`pause`, `pause_asset`) | Blocks `cancel_trade` while paused. |
