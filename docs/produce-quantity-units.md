# Supported Produce Quantity Units and Conversions

**Audience:** cooperative staff creating trades, mediators checking quantities, and contributors changing the trade forms.
**Prerequisites:** the agreed commodity, net weight, and price, and access to the create-trade form.

## Supported units

The [web form](../frontend/src/app/trades/create/steps/Step1Details.tsx) and [mobile form](../mobile/src/screens/CreateTradeScreen.tsx) offer the same four units. `kg` is the default.

| Unit (exact text) | Kilograms per unit | To convert to kg |
| --- | --- | --- |
| `kg` | 1 | quantity x 1 |
| `tonnes` | 1,000 (metric) | quantity x 1,000 |
| `bags (50kg)` | 50 | quantity x 50 |
| `bags (100kg)` | 100 | quantity x 100 |

To convert from kg, divide by the same figure. Bag conversions assume the nominal net weight; weigh bags when the actual weight matters.

**innov8 does not convert units.** Changing the unit leaves the quantity and price as they were. The total is always `quantity x price per unit`.

## Workflow

1. Agree the net weight, unit, and price with the other party.
2. Choose a unit. For baskets, crates, or other bag sizes, weigh the produce and use `kg`.
3. If you change the unit, convert **both** values:
   - new quantity = old quantity x old kg per unit / new kg per unit
   - new price = old price x new kg per unit / old kg per unit
4. Check that the total is unchanged, apart from rounding.
5. Check quantity, unit, price, and total on the review step before signing.

**Example:** 2 tonnes at NGN 450,000 per tonne is 2,000 kg at NGN 450, 40 `bags (50kg)` at NGN 22,500, or 20 `bags (100kg)` at NGN 45,000. Each totals NGN 900,000.

## CSV import

Columns are `commodity,quantity,unit,pricePerUnit,currency,sellerAddress`.

```csv
commodity,quantity,unit,pricePerUnit,currency,sellerAddress
Maize,500,kg,450,NGN,<seller public key>
```

- Use the exact unit text above. The importer checks only that the unit is not empty, so `lbs` or `bags` is not rejected.
- If the unit column is absent, `kg` is assumed.
- Do not use thousands separators. Number parsing stops at a comma, so `1,000` can be read as `1`.

## Failures and escalation

| Problem | Action |
| --- | --- |
| "Quantity must be greater than 0" | Enter a positive number without unit text |
| "Select a unit" | Choose one of the four units |
| Wrong unit found before funding | Cancel and create a corrected trade |
| Wrong unit found after funding | Do not confirm delivery to work around it. Agree a cancellation with the other party, or open a dispute |
| Delivered weight differs | Record the weighing, keep evidence, and use the dispute workflow if you cannot agree |

## What is stored

The [`Trade` model](../backend/prisma/schema.prisma) has no quantity or unit field, and the escrow contract holds only the monetary amount. Keep a signed record of the quantity, unit, and net weight; mediators may need it.

## Privacy

Share the trade ID and weights when asking for help, not personal contact details. Redact names and phone numbers from weighbridge slips when they are not needed.

## For contributors

A new unit must be added to `UNITS` in both forms, their tests, and this table. Give it a fixed kilogram equivalent; units that vary by region or crop are unsafe for pricing.
