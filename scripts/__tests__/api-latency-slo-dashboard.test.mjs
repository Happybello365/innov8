import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const dashboards = readdirSync(new URL("../../infra/grafana/dashboards/", import.meta.url)).map((f) =>
  JSON.parse(read(`infra/grafana/dashboards/${f}`)),
);
const dashboard = dashboards.find((d) => d.uid === "amana-api-latency-slo");
const expressions = dashboard.panels.flatMap((p) => p.targets.map((t) => t.expr));

describe("API latency SLO dashboard", () => {
  it("only uses S2 series that the Prometheus rules record", () => {
    const rules = read("infra/prometheus/slo-recording-rules.yml") + read("infra/prometheus/slo-alerting-rules.yml");
    const series = expressions.filter((e) => e.startsWith("slo:"));
    expect(series.length).toBeGreaterThan(0);
    for (const name of series) expect(rules).toContain(`record: ${name}\n`);
  });

  it("matches the 1000 ms threshold in the S2 rule", () => {
    expect(read("infra/prometheus/slo-recording-rules.yml")).toContain('le="1000"');
    const p95 = dashboard.panels.find((p) => p.title === "Current p95");
    expect(p95.fieldConfig.defaults.thresholds.steps.at(-1).value).toBe(1000);
  });

  it("has unique dashboard uids and panel ids", () => {
    expect(new Set(dashboards.map((d) => d.uid)).size).toBe(dashboards.length);
    expect(new Set(dashboard.panels.map((p) => p.id)).size).toBe(dashboard.panels.length);
  });
});
