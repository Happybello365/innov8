# Delivery sign-off

Issues: #680 (buyer acceptance), #681 (seller confirmation)

Both parties can sign the same delivery document before escrow becomes
releasable:

1. **Seller:** `confirm_seller_delivery(trade_id, delivery_hash)` records the
   seller's confirmation. The trade stays `Funded`.
2. **Buyer:** `accept_delivery(trade_id, delivery_hash)` moves the trade to
   `Delivered`. The hash must equal the one the seller signed.

| Rule | Seller confirmation | Buyer acceptance |
| --- | --- | --- |
| Required signer | The trade's stored seller | The trade's stored buyer |
| Trade status | `Funded` | `Funded` |
| Repeat call | Rejected | Rejected |
| While the contract is paused | Rejected | Rejected |

Signatures are checked by Soroban's `require_auth`, which covers the trade ID
and the hash. A signature cannot be reused for another trade or document.
`delivery_hash` is an IPFS CID or digest, 1 to 256 bytes; keep personal data in
the off-chain document, never in the hash argument.

## Compatibility

The sign-off is optional. `confirm_delivery(trade_id)` works as before for any
trade the seller has not confirmed. Once the seller has confirmed, it is
rejected with `Seller has confirmed delivery; use accept_delivery`, so clients
must support `accept_delivery` before sellers start using the new call.

`get_delivery_signoff(trade_id)` returns the hash and both timestamps. The calls
emit `SLRCNF` and `BYRACC`; acceptance also emits the existing `DELCNF`. The
record is stored under a new key, so no stored trade needs migrating.
