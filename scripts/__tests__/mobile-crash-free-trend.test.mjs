import { analyzeTrend, renderMarkdown } from "../mobile-crash-free-trend.mjs";

const release = (version, day, crashedSessions, extra = {}) => ({
  version,
  platform: "ios",
  releasedAt: `2026-12-${day}`,
  sessions: 10000,
  crashedSessions,
  ...extra,
});
const statuses = (records) => analyzeTrend(records).rows.map((r) => r.status);

describe("mobile-crash-free-trend", () => {
  it("passes healthy releases regardless of input order", () => {
    const result = analyzeTrend([release("1.1.0", "10", 12), release("1.0.0", "01", 10)]);
    expect(result.rows.map((r) => r.version)).toEqual(["1.0.0", "1.1.0"]);
    expect(result.breaches).toEqual([]);
    expect(renderMarkdown(result)).toContain("PASS");
  });

  it("fails a latest release below target", () => {
    const result = analyzeTrend([release("1.0.0", "01", 51)]);
    expect(result.breaches).toHaveLength(1);
    expect(renderMarkdown(result)).toContain("mobile-crash-free.md");
  });

  it("recovers once a healthy release supersedes a bad one", () => {
    const result = analyzeTrend([release("1.0.0", "01", 200), release("1.0.1", "02", 5)]);
    expect(result.rows[0].status).toBe("below-target");
    expect(result.breaches).toEqual([]);
  });

  it("does not judge releases with too few sessions", () => {
    expect(statuses([release("1.0.0", "01", 100, { sessions: 499 })])).toEqual(["low-data"]);
  });

  it("evaluates platforms independently", () => {
    const result = analyzeTrend([release("1.0.0", "01", 100), release("1.0.0", "01", 1, { platform: "android" })]);
    expect(result.breaches.map((r) => r.platform)).toEqual(["ios"]);
  });

  it.each([
    ["empty input", []],
    ["unexpected fields", [release("1.0.0", "01", 1, { email: "x" })]],
    ["impossible counts", [release("1.0.0", "01", 10001)]],
    ["markup in version", [release("<b>", "01", 1)]],
    ["duplicates", [release("1.0.0", "01", 1), release("1.0.0", "02", 1)]],
  ])("rejects %s", (_name, records) => {
    expect(() => analyzeTrend(records)).toThrow();
  });
});
