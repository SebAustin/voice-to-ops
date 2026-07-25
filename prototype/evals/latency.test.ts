import { describe, expect, it } from "vitest";
import { computeLatencyReport, type LatencySample } from "./latency";

function samplesOf(msValues: number[]): LatencySample[] {
  return msValues.map((ms) => ({ fixtureId: "hvac-001-rtu-critical", ms }));
}

describe("computeLatencyReport (PLAN.md §7 reporting rules)", () => {
  it("suppresses p50 below n = 12", () => {
    const report = computeLatencyReport(samplesOf(Array.from({ length: 11 }, (_, i) => i + 1)));
    expect(report.p50Suppressed).toBe(true);
    expect(report.p50).toBeNull();
  });

  it("reports p50 at n = 12", () => {
    const report = computeLatencyReport(samplesOf(Array.from({ length: 12 }, (_, i) => (i + 1) * 1000)));
    expect(report.p50Suppressed).toBe(false);
    expect(report.p50).not.toBeNull();
  });

  it("suppresses p95 below n = 40 even when p50 is reportable", () => {
    const report = computeLatencyReport(samplesOf(Array.from({ length: 12 }, (_, i) => (i + 1) * 1000)));
    expect(report.p95Suppressed).toBe(true);
    expect(report.p95).toBeNull();
  });

  it("reports p95 at n = 40", () => {
    const report = computeLatencyReport(samplesOf(Array.from({ length: 40 }, (_, i) => (i + 1) * 1000)));
    expect(report.p95Suppressed).toBe(false);
    expect(report.p95).not.toBeNull();
  });

  it("always reports the observed max regardless of n", () => {
    const report = computeLatencyReport(samplesOf([5000, 12000, 8000]));
    expect(report.observedMax).toBe(12000);
  });

  it("triggers the escalation rule when the observed max exceeds 30s", () => {
    const report = computeLatencyReport(samplesOf([5000, 31000]));
    expect(report.escalationTriggered).toBe(true);
  });

  it("does not trigger escalation at or below 30s", () => {
    const report = computeLatencyReport(samplesOf([5000, 30000]));
    expect(report.escalationTriggered).toBe(false);
  });

  it("handles zero samples without throwing", () => {
    const report = computeLatencyReport([]);
    expect(report.n).toBe(0);
    expect(report.observedMax).toBeNull();
    expect(report.p50Suppressed).toBe(true);
  });
});
