import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { evaluateBudget, runGate } from "../../frontend/scripts/bundle-size-gate.mjs";

const budgetPath = new URL("../../frontend/bundle-budget.json", import.meta.url);
const summary = { chunks: 2, rawBytes: 9000, gzipBytes: 2048 };

describe("bundle-size-gate", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "bundle-"));
    mkdirSync(path.join(dir, "static", "chunks"), { recursive: true });
    writeFileSync(path.join(dir, "static", "chunks", "a.js"), "console.log(1)");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("passes at the exact budget and fails one byte over", () => {
    expect(evaluateBudget(summary, { owner: "frontend", maxGzipBytes: 2048 }).ok).toBe(true);
    const over = evaluateBudget(summary, { owner: "frontend", maxGzipBytes: 2047 });
    expect(over.ok).toBe(false);
    expect(over.message).toContain("bundle-size-budget.md");
  });

  it("rejects an invalid budget", () => {
    expect(() => evaluateBudget(summary, { owner: "frontend", maxGzipBytes: "1" })).toThrow(/maxGzipBytes/);
    expect(() => evaluateBudget(summary, { maxGzipBytes: 1 })).toThrow(/owner/);
  });

  it("refuses partial output from a failed build", async () => {
    await expect(runGate(dir, budgetPath)).rejects.toThrow(/BUILD_ID/);
  });

  it("accepts the checked-in budget for a completed build", async () => {
    writeFileSync(path.join(dir, "BUILD_ID"), "x");
    expect(JSON.parse(readFileSync(budgetPath, "utf8")).owner).toBe("frontend");
    expect((await runGate(dir, budgetPath)).ok).toBe(true);
  });
});
