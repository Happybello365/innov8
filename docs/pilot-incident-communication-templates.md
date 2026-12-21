# Pilot Incident Communication Templates

This document provides reusable communication templates and an operational runbook for pilot incidents on innov8. It is intended for pilot coordinators, participants, and mediators. It complements — and does not replace — the repository README guidance on cooperative eligibility, wallet safety, mediator responsibilities, and escalation expectations.

> **Scope:** Pilot program only. Templates are written for the pilot's severity levels and communication cadence. Where this document references notification template keys or delivery policy behavior, those are defined in the existing notification system; this document does not redefine them.

---

## 1. Severity Levels (Pilot)

Pilot incidents are classified by impact on participants' ability to complete a cooperative workflow safely. Severity drives the communication cadence in Section 4.

| Severity | Definition | Examples | Target first acknowledgement |
| --- | --- | --- | --- |
| **S1 – Critical** | Funds or wallet state at risk, or a workflow is blocked for all participants. | Suspected unauthorized wallet movement; settlement stuck in an inconsistent state; platform-wide outage during an active cooperative. | 30 minutes (pilot hours) |
| **S2 – Major** | A workflow is blocked for some participants, or data integrity is in question. | A cooperative cannot advance past a required step; a participant cannot access their own records; mediator assignment failing. | 2 hours (pilot hours) |
| **S3 – Minor** | Degraded experience with a workaround; no wallet or data risk. | Notification delivery delays; non-blocking UI errors; documentation mismatch. | 1 business day |
| **S4 – Informational** | No user impact; awareness only. | Planned maintenance; pilot configuration changes. | Next scheduled update |

**Pilot hours** are the coordinator's published support window (see Section 7). Incidents reported outside pilot hours are acknowledged at the start of the next window, except S1, which follows the on-call path in Section 6.

---

## 2. Communication Templates

Templates are keyed to severity. Placeholders use `{{double_braces}}` and must be filled before sending. **Never include secrets, credentials, full wallet addresses, or unnecessary personal data** (see Section 5).

Delivery of these messages uses the existing notification template keys and delivery policy behavior. Do not create parallel delivery paths; reference the notification system's configured channels and retry/quiet-hours policy.

### 2.1 Initial Acknowledgement

Sent by the coordinator (or on-call responder for S1) once an incident is triaged.

**Template key:** `pilot.incident.ack`

```
Subject: [{{severity}}] We've received your report — {{incident_id}}

Hi {{participant_display_name}},

Thank you for reporting this. We've logged it as {{incident_id}} and
classified it as {{severity}} ({{severity_label}}).

What we know so far:
- Reported issue: {{short_summary}}
- Affected workflow: {{workflow_name}}
- Current status: Investigating

What you need to do now:
{{participant_actions}}

What we'll do next:
- {{next_update_time}} — next status update
- We will contact you directly if we need more information.

Wallet safety reminder:
{{wallet_safety_guidance}}

You can reply to this message or use the in-app incident thread to add details.
Please do not share passwords, recovery phrases, private keys, or one-time codes
in any reply.

— {{coordinator_name}}, Pilot Coordinator
```

**Severity-specific `participant_actions`:**

- **S1:** "Pause any pending wallet actions. Do not attempt to move funds until we confirm the current state. If you believe funds are at risk, follow the wallet-safety guidance below immediately."
- **S2:** "You can continue other workflows. Avoid retrying the affected step until we confirm it is safe."
- **S3:** "No action needed. You can continue using the workaround described below."
- **S4:** "No action needed."

### 2.2 Status Update

Sent at the cadence defined in Section 4 until the incident is resolved.

**Template key:** `pilot.incident.status`

```
Subject: [{{severity}}] Update on {{incident_id}} — {{status_headline}}

Hi {{participant_display_name}},

This is a status update on {{incident_id}} ({{severity}}).

Current status: {{status}} (Investigating / Identified / Mitigating / Monitoring)
Last update: {{last_update_time}}
Next update: {{next_update_time}}

What changed since the last update:
{{changes_since_last_update}}

Impact on you:
{{participant_impact}}

What you need to do now:
{{participant_actions}}

Wallet safety reminder:
{{wallet_safety_guidance}}

— {{coordinator_name}}, Pilot Coordinator
```

### 2.3 Resolution

Sent when the underlying cause is fixed and the workflow is confirmed working.

**Template key:** `pilot.incident.resolved`

```
Subject: [{{severity}}] {{incident_id}} resolved — {{resolution_headline}}

Hi {{participant_display_name}},

{{incident_id}} has been resolved as of {{resolved_time}}.

What happened:
{{plain_language_summary}}

What we changed:
{{remediation_summary}}

What you need to do now:
{{participant_actions}}

We are monitoring for {{monitoring_window}} to confirm the fix holds.
If you see the issue again, reply to this message or open a new report
referencing {{incident_id}}.

Wallet safety reminder:
{{wallet_safety_guidance}}

— {{coordinator_name}}, Pilot Coordinator
```

### 2.4 Closure

Sent after the monitoring window passes and any follow-up actions are assigned.

**Template key:** `pilot.incident.closed`

```
Subject: [{{severity}}] {{incident_id}} closed — summary and follow-ups

Hi {{participant_display_name}},

{{incident_id}} is now closed as of {{closed_time}}.

Summary:
- Severity: {{severity}}
- Duration: {{duration}}
- Root cause: {{root_cause_summary}}
- Resolution: {{resolution_summary}}

Follow-up actions:
{{follow_up_actions}}

If you have questions or believe this incident is not fully resolved,
reply to this message within {{reopen_window}} to reopen it, or follow the
dispute-escalation path described in the pilot runbook.

Thank you for your patience and for helping us improve the pilot.

— {{coordinator_name}}, Pilot Coordinator
```

---

## 3. Roles and Responsibilities

### 3.1 Pilot Coordinator

The coordinator owns the incident end to end.

- **Triage:** Classify severity within the target acknowledgement time (Section 1). Reclassify if new information changes impact.
- **Communicate:** Send the acknowledgement, status updates at the required cadence, resolution, and closure using the templates in Section 2.
- **Coordinate:** Assign an owner for each incident, track remediation, and confirm the fix with the reporter before resolving.
- **Safeguard:** Apply wallet-safety guidance (Section 5.1) and privacy rules (Section 5.2) to every message. Never request secrets.
- **Escalate:** Route disputes and unresolved disagreements through the escalation path (Section 6).
- **Record:** Keep an incident log with severity, timeline, communications sent, and completion criteria met (Section 8).

### 3.2 Participant

- **Report:** Report incidents through the in-app incident channel with a clear description and the affected workflow. Do not include secrets or unnecessary personal data.
- **Respond:** Provide requested details promptly and confirm whether the resolution works for them.
- **Follow wallet-safety guidance:** Pause wallet actions when instructed for S1/S2 incidents.
- **Escalate disputes:** If unsatisfied with the resolution, use the dispute-escalation path (Section 6) rather than contacting other participants directly.

### 3.3 Mediator

Mediators are engaged for disputes and cooperative-level disagreements, consistent with the README's mediator responsibilities.

- **Receive escalations:** Handle disputes escalated per Section 6.
- **Facilitate:** Help participants reach agreement without accessing participant secrets or unnecessary personal data.
- **Document:** Record the outcome and any follow-up actions in the incident thread.

---

## 4. Communication Cadence

Cadence is measured from the last communication sent. If there is no new information, send a status update stating that investigation is ongoing.

| Severity | Acknowledgement | Status updates | Resolution | Closure |
| --- | --- | --- | --- | --- |
| **S1** | 30 min | Every 1 hour until resolved | Immediately on fix confirmation | After 24h monitoring window |
| **S2** | 2 hours | Every 4 hours (pilot hours) | On fix confirmation | After 24h monitoring window |
| **S3** | 1 business day | Daily until resolved | On fix confirmation | With resolution message |
| **S4** | Next scheduled update | As needed | N/A | N/A |

Delivery timing, quiet hours, and retry behavior follow the existing notification delivery policy. If a message cannot be delivered, the coordinator must use the fallback channel defined in the pilot configuration and note it in the incident log.

---

## 5. Safeguards

### 5.1 Wallet-Safety Guidance

Include the applicable guidance in every acknowledgement, status update, and resolution message.

**Standard guidance (S2–S4):**

> Your wallet credentials are never needed to resolve a pilot incident. We will not ask for your password, recovery phrase, private keys, or one-time codes. If anyone requests them, stop and report it to the coordinator immediately.

**Elevated guidance (S1):**

> **Wallet safety — action required:** Pause pending wallet actions and do not move funds until we confirm the current state. We will never ask for your recovery phrase, private keys, or one-time codes. Verify any instruction through the in-app incident thread before acting.

**Coordinator rules:**

- Never request or accept secrets, recovery phrases, private keys, or one-time codes.
- Never ask a participant to sign a transaction to "verify" their identity.
- Refer to wallets by participant display name or an internal reference, not by full address, in communications.
- Direct participants to the README wallet-safety guidance for standing rules.

### 5.2 Privacy and Data Minimization

- **No secrets:** Never include or request credentials, tokens, keys, or recovery phrases in any communication.
- **Minimal PII:** Use display names. Do not include email addresses, phone numbers, government identifiers, or full wallet addresses in incident messages or logs unless strictly required and approved by the participant.
- **Need-to-know:** Share incident details only with the coordinator, the affected participant(s), and — for disputes — the assigned mediator.
- **Retention:** Incident logs follow the repository's existing data-retention policy. Do not create parallel stores of personal data.
- **Redaction:** When quoting participant reports in updates, redact any personal data the participant included.

---

## 6. Dispute-Escalation Paths

Disputes follow the README's dispute-escalation safeguards. The pilot path is:

1. **Coordinator review (default):** The participant replies to the incident thread within the reopen window (default 7 days) or opens a new report referencing the incident ID. The coordinator reviews and responds within the severity's acknowledgement time.
2. **Mediator escalation:** If the participant and coordinator cannot agree, either party requests mediator involvement through the in-app escalation channel. The mediator is assigned per the README's mediator responsibilities.
3. **Pilot steering review:** If mediation does not resolve the dispute, the mediator escalates to the pilot steering group with a summary that excludes secrets and unnecessary personal data.
4. **Record:** Each escalation step is recorded in the incident thread with the decision and rationale.

**S1 incidents** bypass step 1 for wallet-safety concerns: the coordinator engages the on-call path immediately and notifies the mediator if a participant's funds are affected.

---

## 7. Operational Configuration

The following pilot configuration values are referenced by this runbook. They are set in the pilot's operational configuration, not hard-coded in templates.

| Setting | Purpose | Default |
| --- | --- | --- |
| `pilot.support_hours` | Defines "pilot hours" for cadence targets. | Published per pilot cohort |
| `pilot.on_call_channel` | Fallback channel for S1 outside pilot hours. | Configured per cohort |
| `pilot.reopen_window` | Time a participant has to reopen a closed incident. | 7 days |
| `pilot.monitoring_window` | Post-resolution monitoring period. | 24 hours |
| `pilot.notification_template_prefix` | Prefix for notification template keys (`pilot.incident.*`). | `pilot.incident` |

Notification delivery (channels, retries, quiet hours) is governed by the existing delivery policy and is not redefined here.

---

## 8. Completion Criteria

An incident is **complete** when all of the following are true:

- [ ] Severity was assigned and, if changed, the change was recorded with rationale.
- [ ] Acknowledgement, status updates, resolution, and closure were sent at the required cadence (or the gap was explained in the log).
- [ ] The reporter confirmed the resolution works, or the reopen window passed without a reopen request.
- [ ] Wallet-safety guidance was included in every message and no secrets were requested or received.
- [ ] No unnecessary personal data was included in messages or logs.
- [ ] Any dispute was resolved or escalated per Section 6, with the outcome recorded.
- [ ] Follow-up actions (if any) have named owners and due dates.
- [ ] The incident log is complete and retained per policy.

The coordinator marks the incident closed only after these criteria are met.

---

## 9. Pilot-Readiness Checklist

Use this checklist to confirm participants can complete the incident workflow before the pilot starts and at each cohort review.

**Coordinator readiness**

- [ ] Severity definitions (Section 1) are shared with the pilot cohort.
- [ ] Notification template keys `pilot.incident.ack`, `pilot.incident.status`, `pilot.incident.resolved`, and `pilot.incident.closed` are configured and tested through the existing notification system.
- [ ] Delivery policy (channels, quiet hours, retries) is verified for pilot participants.
- [ ] On-call path for S1 is configured and reachable.
- [ ] Mediator assignment path is tested.
- [ ] Incident log template is available and retention is confirmed.

**Participant readiness**

- [ ] Participants know how to report an incident and what information to include (and not include).
- [ ] Participants have reviewed the wallet-safety guidance in the README and Section 5.1.
- [ ] Participants know the dispute-escalation path (Section 6).

**Representative scenario test**

Run this scenario with a representative participant and confirm each step:

1. Participant reports an S2 incident (e.g., a cooperative step is blocked).
2. Coordinator acknowledges within 2 hours using `pilot.incident.ack`, including wallet-safety guidance.
3. Coordinator sends at least one status update using `pilot.incident.status`.
4. Coordinator resolves and sends `pilot.incident.resolved`; participant confirms the fix.
5. Coordinator sends `pilot.incident.closed` after the monitoring window.
6. Verify no message requested secrets or included unnecessary personal data.
7. Verify the incident meets all completion criteria in Section 8.

**Regression checks (behavior that must remain unchanged)**

- [ ] Existing notification template keys and delivery policy behavior are unchanged.
- [ ] README wallet-safety, privacy, mediator, and escalation guidance is unchanged and still referenced.
- [ ] Authorization and data-minimization behavior in the incident channel is unchanged.
- [ ] Existing cooperative workflows outside incident handling are unaffected.

---

## 10. References

- Repository README: cooperative eligibility, wallet safety, mediator responsibilities, and escalation expectations.
- Existing notification system: template keys and delivery policy behavior.
- Existing data-retention policy.
</｜｜DSML｜｜ parameter>
</｜｜DSML｜｜ invoke>
</｜｜DSML｜｜ calls>