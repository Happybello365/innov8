# NeuroWealth API Contract

## Trade Completion Event Taxonomy

### Intended users
- **Operations and support engineers** monitoring trade lifecycle health and settlement outcomes.
- **Product and pilot leads** tracking pilot progress and completion rates.
- **Data and analytics consumers** building operational measures without personal data.

### Inputs
Trade completion events are derived from existing trade lifecycle records and settlement status updates. Inputs are limited to:
- `trade_id` (opaque identifier)
- `event_type` (taxonomy value below)
- `occurred_at` (UTC timestamp)
- `settlement_status` (where applicable)
- `failure_reason_code` (categorical code, never free-text personal data)

No secrets, credentials, wallet addresses, names, emails, or other unnecessary personal data may be included in event payloads.

### Event taxonomy
Use consistent trade and settlement terminology across all producers and consumers:

| Event type | Meaning | Terminal |
| --- | --- | --- |
| `trade.created` | Trade request accepted and recorded. | No |
| `trade.submitted` | Trade submitted to the execution venue. | No |
| `trade.executed` | Trade execution confirmed by the venue. | No |
| `trade.settled` | Settlement completed successfully. | Yes (success) |
| `trade.failed` | Trade failed before execution; see `failure_reason_code`. | Yes (failure) |
| `trade.cancelled` | Trade cancelled before execution. | Yes (failure) |
| `trade.settlement_failed` | Execution occurred but settlement did not complete. | Yes (failure) |

`failure_reason_code` values are categorical (for example `insufficient_funds`, `venue_rejected`, `timeout`, `settlement_rejected`) and must not contain personal data.

### Measurable outcome
- **Trade completion rate**: `trade.settled` divided by terminal trade events over a defined window.
- **Settlement failure rate**: `trade.settlement_failed` divided by executed trades.
- **Pilot progress**: count of `trade.settled` events per pilot cohort over time.

### Validation scenarios
Representative successful and failure lifecycle cases:

1. **Successful trade**: `trade.created` → `trade.submitted` → `trade.executed` → `trade.settled`.
2. **Pre-execution failure**: `trade.created` → `trade.failed` with `failure_reason_code`.
3. **Cancellation**: `trade.created` → `trade.cancelled`.
4. **Settlement failure**: `trade.created` → `trade.submitted` → `trade.executed` → `trade.settlement_failed` with `failure_reason_code`.

Regression expectation: existing trade lifecycle behavior and authorization remain unchanged; events are additive and do not alter trade execution or settlement logic.

### User-facing behavior and operational configuration
- Event emission is additive and does not change user-facing trade flows.
- Operational dashboards and alerts consume the taxonomy above; configuration of retention and aggregation windows is managed by the data platform and must preserve data minimization.
- Authorization and privacy requirements remain intact: only authorized operational roles may access aggregated trade completion metrics.
