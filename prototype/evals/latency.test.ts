import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeLatencyReport, readAllLatencySamples, type LatencySample } from "./latency";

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

  it("RM-14 — filters out non-finite ms values (NaN/undefined/Infinity) instead of letting them corrupt the stats", () => {
    const samples: LatencySample[] = [
      { fixtureId: "hvac-001-rtu-critical", ms: 1000 },
      { fixtureId: "hvac-001-rtu-critical", ms: NaN },
      { fixtureId: "hvac-001-rtu-critical", ms: undefined as unknown as number },
      { fixtureId: "hvac-001-rtu-critical", ms: Infinity },
      { fixtureId: "hvac-001-rtu-critical", ms: 2000 },
    ];
    const report = computeLatencyReport(samples);
    expect(report.n).toBe(2);
    expect(report.observedMax).toBe(2000);
  });
});

describe("readAllLatencySamples (RM-14 — warns on an unusable results file rather than silently dropping it)", () => {
  let dir: string;

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("warns and skips a corrupt (unparseable) JSON file, but still pools samples from the valid ones", () => {
    dir = mkdtempSync(join(tmpdir(), "latency-test-"));
    writeFileSync(join(dir, "good.json"), JSON.stringify({ runs: [{ fixtureId: "hvac-001-rtu-critical", ms: 5000 }] }));
    writeFileSync(join(dir, "corrupt.json"), "{not valid json");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const samples = readAllLatencySamples(dir);

    expect(samples).toEqual([{ fixtureId: "hvac-001-rtu-critical", ms: 5000 }]);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("corrupt.json"));
  });

  it("returns an empty array without warning when the directory itself does not exist", () => {
    dir = join(tmpdir(), "latency-test-does-not-exist");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(readAllLatencySamples(dir)).toEqual([]);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
