# Mobile trade formatting

Mobile uses the web client's default `en-NG` conventions. Naira prices use
the ₦ symbol and two fraction digits. cNGN and USDC display two fraction digits,
while XLM supports up to seven. Trade quantities use locale grouping and retain
the unit supplied by the API. Dates use day-month-year order in the device's
time zone. Formatting is display-only and leaves API amounts and units intact.

## Quantity units

`formatQuantity(value, unit)` groups the number and appends a localized unit
label via `formatUnit(unit)`. Known units are mapped for display only:

| API unit       | Display label  |
| -------------- | -------------- |
| `kg`           | `kg`           |
| `tonnes`       | `t`            |
| `bags (50kg)`  | `bags (50 kg)` |
| `bags (100kg)` | `bags (100 kg)` |

Unknown units are shown verbatim (trimmed), and a missing or blank unit omits
the label entirely. The API payload always keeps the original unit string, so
offline-queued trades and retries resend exactly what the user selected.
