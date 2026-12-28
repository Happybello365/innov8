# Runbook: frontend bundle size budget

**Owner:** Frontend team. **Workflow:** `.github/workflows/bundle-size-budget.yml`

The gate compiles the frontend and fails when all client JavaScript chunks,
gzipped, exceed `maxGzipBytes` in `frontend/bundle-budget.json`. The initial
budget is 1,000,000 bytes; the bundle measured 937,092 bytes when it was set.
Compile mode skips type checking, so a pass says nothing about type errors.

## Run it locally

```bash
cd frontend
npm ci
npx next build --experimental-build-mode compile
node scripts/bundle-size-gate.mjs
```

| Exit | Meaning | Action |
|---|---|---|
| 0 | Within budget | None |
| 1 | Over budget | Follow the recovery steps |
| 2 | Not measured (no completed build, or invalid budget file) | Fix the build or the file |

## Recovery

1. Compare with the base branch to find the change that added the weight.
2. Remove or replace the dependency, or load it with `next/dynamic`.
3. If the growth is justified, raise `maxGzipBytes` in the same pull request
   and explain why. A frontend owner must approve it.

To rehearse a failure, set `maxGzipBytes` to `1` locally and run the gate.
To roll back the gate, revert its workflow; it does not affect deployments.
