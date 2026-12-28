/**
 * Mobile crash-free release trend (issue #722).
 *
 * Usage: node scripts/mobile-crash-free-trend.mjs <release-health.json>
 *
 * Input: [{ version, platform, releasedAt, sessions, crashedSessions }]
 * Only aggregate counts are accepted; any other field is rejected so user or
 * device data cannot reach CI logs.
 *
 * Exit codes: 0 healthy, 1 threshold breached, 2 invalid input.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const TARGET = 0.995; // minimum crash-free session rate
export const MAX_DROP = 0.005; // maximum drop from the previous release
export const MIN_SESSIONS = 500; // below this a rate is too noisy to judge

const FIELDS = ["version", "platform", "releasedAt", "sessions", "crashedSessions"];

function validate(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("expected a non-empty array of releases");
  }
  const seen = new Set();
  records.forEach((r, i) => {
    const fail = (why) => {
      throw new Error(`release[${i}]: ${why}`);
    };
    if (!r || typeof r !== "object") fail("must be an object");
    if (Object.keys(r).some((k) => !FIELDS.includes(k))) fail(`only ${FIELDS.join(", ")} are allowed`);
    if (typeof r.version !== "string" || !/^\d+\.\d+\.\d+$/.test(r.version)) fail("version must be x.y.z");
    if (!["ios", "android"].includes(r.platform)) fail("platform must be ios or android");
    if (typeof r.releasedAt !== "string" || Number.isNaN(Date.parse(r.releasedAt))) fail("releasedAt must be a date");
    if (!Number.isSafeInteger(r.sessions) || r.sessions < 0) fail("sessions must be a count");
    if (!Number.isSafeInteger(r.crashedSessions) || r.crashedSessions < 0 || r.crashedSessions > r.sessions) {
      fail("crashedSessions must be a count no larger than sessions");
    }
    const key = `${r.platform}@${r.version}`;
    if (seen.has(key)) fail("duplicate platform and version");
    seen.add(key);
  });
}

export function analyzeTrend(records) {
  validate(records);
  const rows = [];
  for (const platform of ["ios", "android"]) {
    let previous = null;
    const releases = records
      .filter((r) => r.platform === platform)
      .sort((a, b) => Date.parse(a.releasedAt) - Date.parse(b.releasedAt));
    releases.forEach((r, i) => {
      const latest = i === releases.length - 1;
      if (r.sessions < MIN_SESSIONS) {
        rows.push({ ...r, latest, rate: null, delta: null, status: "low-data" });
        return;
      }
      const rate = 1 - r.crashedSessions / r.sessions;
      const delta = previous === null ? null : rate - previous;
      const status = rate < TARGET ? "below-target" : delta !== null && delta < -MAX_DROP ? "regressed" : "ok";
      rows.push({ ...r, latest, rate, delta, status });
      previous = rate;
    });
  }
  // Only the newest release per platform is actionable; older ones are history.
  const breaches = rows.filter((r) => r.latest && ["below-target", "regressed"].includes(r.status));
  return { rows, breaches };
}

const pct = (n) => (n === null ? "n/a" : `${(n * 100).toFixed(2)}%`);

export function renderMarkdown({ rows, breaches }) {
  return [
    "## Mobile crash-free release trend",
    "",
    "| Platform | Version | Sessions | Crash-free | Change | Status |",
    "|---|---|---:|---:|---:|---|",
    ...rows.map(
      (r) => `| ${r.platform} | ${r.version} | ${r.sessions} | ${pct(r.rate)} | ${pct(r.delta)} | ${r.status} |`,
    ),
    "",
    breaches.length
      ? `**FAIL** (owner: mobile): ${breaches.map((r) => `${r.platform} ${r.version} ${r.status}`).join(", ")}. See docs/runbooks/mobile-crash-free.md.`
      : "**PASS**: no latest release breaches the crash-free thresholds.",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = analyzeTrend(JSON.parse(readFileSync(process.argv[2], "utf8")));
    console.log(renderMarkdown(result));
    if (result.breaches.length) process.exitCode = 1;
  } catch (error) {
    console.error(`ERROR: release health could not be evaluated: ${error.message}`);
    process.exitCode = 2;
  }
}
