import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getJobsSnapshot,
  hydrateFromStorage,
  loadDemoJobs,
  resetDemoData,
  saveJob,
  toggleActionItemDone,
} from "@/features/jobs/jobStore";
import { totalOpenActionCount } from "@/features/jobs/openActions";
import { JOB_STORE_STORAGE_KEY, type Job } from "@/features/jobs/types";

describe("jobStore — empty -> seed -> reset cycle (PLAN.md §4.5)", () => {
  beforeEach(() => {
    resetDemoData();
    window.localStorage.clear();
  });

  it("starts genuinely empty", () => {
    expect(getJobsSnapshot()).toEqual([]);
  });

  it("Load demo jobs seeds exactly the 4 fixture jobs, newest first", () => {
    loadDemoJobs();
    const jobs = getJobsSnapshot();
    expect(jobs).toHaveLength(4);
    expect(jobs[0].jobNumber).toBe("#0417");
    expect(jobs[3].jobNumber).toBe("#0414");
  });

  it("the seeded state totals 11 open action items (UX-SPEC.md §3 wireframe-data note)", () => {
    loadDemoJobs();
    expect(totalOpenActionCount(getJobsSnapshot())).toBe(11);
  });

  it("Reset demo data clears back to true zero", () => {
    loadDemoJobs();
    resetDemoData();
    expect(getJobsSnapshot()).toEqual([]);
  });

  it("mirrors state to localStorage on every mutation", () => {
    loadDemoJobs();
    const raw = window.localStorage.getItem("voice-to-ops:jobs:v1");
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw ?? "[]")).toHaveLength(4);
  });

  it("saveJob upserts by id, keeping the newest first", () => {
    loadDemoJobs();
    const before = getJobsSnapshot();
    const updated: Job = { ...before[1], title: "Updated title" };
    saveJob(updated);
    const after = getJobsSnapshot();
    expect(after).toHaveLength(4);
    expect(after[0].id).toBe(updated.id);
    expect(after[0].title).toBe("Updated title");
  });

  it("toggleActionItemDone moves an action item between open and done", () => {
    loadDemoJobs();
    const job = getJobsSnapshot()[0];
    const actionId = job.report.actionItems[0].id;
    const before = totalOpenActionCount(getJobsSnapshot());

    toggleActionItemDone(job.id, actionId);
    expect(totalOpenActionCount(getJobsSnapshot())).toBe(before - 1);

    toggleActionItemDone(job.id, actionId);
    expect(totalOpenActionCount(getJobsSnapshot())).toBe(before);
  });
});

describe("jobStore — hydrateFromStorage never crashes on garbage (SECURITY.md L-3)", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetDemoData();
    window.localStorage.clear();
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("discards a corrupt entry but keeps a valid one from the same mirror, with a console.warn", () => {
    loadDemoJobs();
    const validJob = getJobsSnapshot()[0];
    resetDemoData();
    window.localStorage.clear();

    window.localStorage.setItem(
      JOB_STORE_STORAGE_KEY,
      JSON.stringify([validJob, { totally: "not a job" }, "just a string", 42]),
    );

    hydrateFromStorage();

    const jobs = getJobsSnapshot();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].id).toBe(validJob.id);
    expect(warnSpy).toHaveBeenCalled();
  });

  it("starts from empty (never throws) when the stored value is invalid JSON", () => {
    window.localStorage.setItem(JOB_STORE_STORAGE_KEY, "{not valid json");

    expect(() => hydrateFromStorage()).not.toThrow();
    expect(getJobsSnapshot()).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
  });

  it("starts from empty (never throws) when the stored value is valid JSON but not an array", () => {
    window.localStorage.setItem(JOB_STORE_STORAGE_KEY, JSON.stringify({ not: "an array" }));

    expect(() => hydrateFromStorage()).not.toThrow();
    expect(getJobsSnapshot()).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
  });
});
