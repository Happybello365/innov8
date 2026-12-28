# Runbook: mobile crash-free release trend

**Owner:** Mobile team. **Workflow:** `.github/workflows/mobile-crash-free-trend.yml` (daily, 07:00 UTC)

The report shows the crash-free session rate for each release and platform. It
fails when the latest release is below 99.5%, or more than 0.5 percentage
points below the previous release. Releases with fewer than 500 sessions are
shown as `low-data` and not judged.

## Setup required

The app reports crashes but does not count sessions, so a crash-free rate needs
a release-health source that does. Until one is configured, each run warns
**NOT EVALUATED**. That is not a pass.

| Repository secret | Purpose |
|---|---|
| `MOBILE_RELEASE_HEALTH_URL` | HTTPS endpoint returning the JSON below |
| `MOBILE_RELEASE_HEALTH_TOKEN` | Read-only bearer token for that endpoint |

```json
[{ "version": "1.2.0", "platform": "ios", "releasedAt": "2026-12-01", "sessions": 10000, "crashedSessions": 12 }]
```

Send aggregate counts only. Any other field is rejected, which keeps user and
device data out of CI logs.

## Recovery

1. Find the failing platform and version in the job summary.
2. Group that version's crash reports by message to find the main cause.
3. Halt the staged rollout in App Store Connect or Google Play.
4. Ship a fixed build with a higher version. Stores cannot roll users back.
5. The check passes once the new release has 500 sessions and meets the target.

Exit code 2 means the data was invalid; fix the source before trusting a rate.

## Rehearse and roll back

Save the example above to a file, set `crashedSessions` to `100`, and run
`node scripts/mobile-crash-free-trend.mjs <file>`; it should exit 1. To roll
back, disable the workflow. It never changes a release.
