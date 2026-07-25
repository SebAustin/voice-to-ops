import { describe, expect, it } from "vitest";
import { buildDemoJobs } from "@/features/jobs/demoSeed";
import { doneActionCount, openActionCount, totalOpenActionCount, worstSeverity } from "@/features/jobs/openActions";

describe("openActions", () => {
  it("matches the per-row open-action counts in UX-SPEC.md §3 Screen 1 (6 / 1 / 3 / 1)", () => {
    const jobs = buildDemoJobs();
    const counts = jobs.map((j) => openActionCount(j));
    expect(counts).toEqual([6, 1, 3, 1]);
  });

  it("totals 11 open actions across the seed", () => {
    expect(totalOpenActionCount(buildDemoJobs())).toBe(11);
  });

  it("worstSeverity is undefined for a zero-finding job (hvac-004)", () => {
    const jobs = buildDemoJobs();
    const zeroFindingJob = jobs.find((j) => j.report.findings.length === 0);
    expect(zeroFindingJob).toBeDefined();
    expect(worstSeverity(zeroFindingJob!)).toBeUndefined();
  });

  it("worstSeverity picks critical over major/minor", () => {
    const jobs = buildDemoJobs();
    const critical = jobs.find((j) => j.id === "hvac-001-rtu-critical");
    expect(worstSeverity(critical!)).toBe("critical");
  });

  it("doneActionCount is 0 until an item is ticked", () => {
    const [job] = buildDemoJobs();
    expect(doneActionCount(job)).toBe(0);
  });
});
