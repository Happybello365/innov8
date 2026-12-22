# Supported produce quantity units and conversions

**Audience:** cooperative coordinators and buyers entering trades, and contributors changing the trade forms.

**Prerequisites:** a measured net weight or bag count, and a price agreed for the same unit.

## Supported units

Web and mobile offer the same four values:

| Unit value | Equivalent in kg | Equivalent in tonnes |
|---|---:|---:|
| `kg` | 1 | 0.001 |
| `tonnes` | 1,000 | 1 |
| `bags (50kg)` | 50 | 0.05 |
| `bags (100kg)` | 100 | 0.1 |

Tonnes are metric. Bag sizes mean net produce weight, excluding packaging. The lists are defined in [`Step1Details.tsx`](../frontend/src/app/trades/create/steps/Step1Details.tsx) and [`CreateTradeScreen.tsx`](../mobile/src/screens/CreateTradeScreen.tsx).

**The apps do not convert units.** Changing the unit leaves the quantity and price as typed. Convert both yourself.

## Convert quantity and price

```text
new quantity = old quantity x old unit in kg / new unit in kg
new price    = old price    x new unit in kg / old unit in kg
```

Example: 2.5 tonnes at NGN 600,000 per tonne.

| Unit | Quantity | Price per unit (NGN) | Total (NGN) |
|---|---:|---:|---:|
| `tonnes` | 2.5 | 600,000 | 1,500,000 |
| `kg` | 2,500 | 600 | 1,500,000 |
| `bags (50kg)` | 50 | 30,000 | 1,500,000 |
| `bags (100kg)` | 25 | 60,000 | 1,500,000 |

The total must not change. If it does, one of the two values was not converted.

## Workflow

1. Weigh the produce and agree the net weight with the other party.
2. Choose the unit used in the price agreement. If bags are not 50 kg or 100 kg net, use `kg`.
3. Enter a quantity greater than zero, using a decimal point and no thousands separators.
4. Enter the price for **one** of the selected unit.
5. Check that quantity x price matches the agreed total on the review screen.
6. Keep the agreed quantity and unit in your own trade records before signing.

For CSV import, use the exact unit values above. A missing `unit` column defaults to `kg`, and imported text is not converted, so check every preview row.

## What is stored

Escrow uses only the total amount. The trade record and contract have no quantity or unit field, and the web app's create request does not send them. Do not rely on innov8 as the only record of the agreed weight; use the delivery paperwork and evidence too.

## Failures and escalation

| Problem | Action |
|---|---|
| Quantity is empty, zero, or negative | Correct it; the form blocks progress. |
| Wrong unit noticed before signing | Go back, then correct quantity and price together. |
| Wrong unit noticed after creation, before deposit | Do not deposit. Cancel and create a corrected trade. |
| Wrong unit noticed after deposit | Contact the other party and your coordinator. Agree cancellation, or open a dispute if you cannot agree. |
| Delivered weight differs | Record the measured weight and follow the dispute process before funds are released. |

See the [trade status lifecycle](./trade-status-lifecycle.md) for which actions are available at each stage.

## Privacy

Weight records need the trade ID, commodity, net weight, unit, and date. Avoid adding farmer names, phone numbers, or farm locations unless a dispute requires them.

## Adding a unit

Update the web and mobile lists together, add tests, and update this table. Give every unit a fixed kilogram value; avoid local measures whose weight varies.
