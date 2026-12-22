# Asset decimals

Issue: #689

Tokens can have different numbers of decimals, so the same raw amount can be worth very
different sums. The mediator quorum threshold is a single number for all assets, so the
contract converts a trade's amount to **7 decimals** before comparing the two.

`normalize_amount(asset, amount)` shows the converted value:

| Token decimals | Raw amount | At 7 decimals |
|---:|---:|---:|
| 6 | 100,000,000 | 1,000,000,000 |
| 7 | 1,000,000,000 | 1,000,000,000 |
| 9 | 100,000,000,000 | 1,000,000,000 |

- **Payments are never converted.** Deposits, releases, refunds and fees use the token's
  own units.
- Decimals come from `allow_asset`. If the asset is not registered, the contract asks the
  token itself.
- Converting from more than 7 decimals rounds down.

## For administrators

- Set `value_threshold` in 7-decimal units: 1,000 tokens is `10000000000`.
- Nothing changes for 7-decimal assets such as USDC and cNGN on Stellar.
- For other assets, the point at which a quorum is needed changes. Check the decimals
  registered with `allow_asset` before upgrading, because a wrong value moves the
  threshold.
