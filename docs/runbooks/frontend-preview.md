# Runbook: frontend PR previews

**Owner:** Frontend lead. **Escalation:** Security lead, then platform on-call.

[`frontend-preview.yml`](../../.github/workflows/frontend-preview.yml) builds each
PR that touches `frontend/`, starts it, checks that `/` responds, and uploads the
build for 3 days. There is **no hosted URL**: reviewers run the preview locally,
with the two commands printed in the run summary (needs `gh`, Node 20 and npm).

```bash
gh run download <run-id> -R <owner>/<repo> -n frontend-preview
./scripts/frontend-preview.sh serve frontend-preview.tar.gz <sha256>
```

`serve` checks the digest, listens on `127.0.0.1:3100` (`PREVIEW_PORT` overrides
it), and deletes its files on exit. API calls go to `http://localhost:4000`, so
start a local backend for pages that need data.

## Security and privacy

The job runs PR code with a read-only token and no secrets, so it works for
forks. Never add secrets to it or switch it to `pull_request_target`. A preview
is unreviewed code: read the diff before serving it, and use only test wallets
and synthetic data.

## Failure and recovery

| Failure | What to do |
| --- | --- |
| `npm ci` or build | Reproduce in `frontend/`, fix, and push; a new run replaces the old one. |
| Smoke test | Read the server log printed in the step. |
| Digest mismatch | Download again; if it persists, do not run it, and escalate. |
| Artifact expired | Re-run the workflow. |

To roll back, serve the artifact and digest from an earlier run. Previews never
affect staging or production. To withdraw one early, delete the artifact from its
run page.

**Known state (2026-12-22):** `npm run build` fails on `main` with JSX syntax
errors, including in `src/app/mediator/disputes/page.tsx`. Previews will fail at
the build step until those are fixed.
