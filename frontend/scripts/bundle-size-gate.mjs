import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { summarizeBundle } from "./bundle-size-report.mjs";

const kib = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;

export function evaluateBudget(summary, budget) {
  if (!Number.isSafeInteger(budget?.maxGzipBytes) || budget.maxGzipBytes < 1) {
    throw new Error("maxGzipBytes must be a positive integer");
  }
  if (typeof budget.owner !== "string" || !budget.owner.trim()) {
    throw new Error("owner must be a non-empty string");
  }
  const remaining = budget.maxGzipBytes - summary.gzipBytes;
  const ok = remaining >= 0;
  const usage = `${kib(summary.gzipBytes)} gzipped across ${summary.chunks} chunks (budget ${kib(budget.maxGzipBytes)})`;
  return {
    ok,
    message: ok
      ? `PASS: ${usage}, ${kib(remaining)} remaining.`
      : `FAIL: ${usage}, over by ${kib(-remaining)}. Owner: ${budget.owner}. ` +
        "Run `npm run analyze` in frontend/ and see docs/runbooks/bundle-size-budget.md.",
  };
}

export async function runGate(buildDirectory, budgetPath) {
  // Next.js leaves partial chunks behind when a build fails; BUILD_ID only
  // exists after a successful build.
  await access(path.join(buildDirectory, "BUILD_ID")).catch(() => {
    throw new Error(`No completed build in ${buildDirectory} (BUILD_ID is missing)`);
  });
  const budget = JSON.parse(await readFile(budgetPath, "utf8"));
  return evaluateBudget(await summarizeBundle(buildDirectory), budget);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [buildDirectory = ".next", budgetPath = "bundle-budget.json"] = process.argv.slice(2);
  try {
    const result = await runGate(buildDirectory, budgetPath);
    console.log(result.message);
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(`ERROR: bundle budget could not be evaluated: ${error.message}`);
    process.exitCode = 2;
  }
}
