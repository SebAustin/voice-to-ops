import { beforeEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { act } from "react";
import { loadDemoJobs, resetDemoData } from "@/features/jobs/jobStore";
import { useJobs } from "@/features/jobs/useJobs";

describe("useJobs", () => {
  beforeEach(() => {
    resetDemoData();
    window.localStorage.clear();
  });

  it("returns the current jobs snapshot and re-renders on store changes", () => {
    const { result } = renderHook(() => useJobs());
    expect(result.current).toEqual([]);

    act(() => {
      loadDemoJobs();
    });

    expect(result.current).toHaveLength(4);
  });

  it("hydrates from a previously-persisted localStorage mirror on mount", () => {
    loadDemoJobs();
    resetDemoData();
    // Simulate a fresh mount after a prior session seeded localStorage directly.
    window.localStorage.setItem(
      "voice-to-ops:jobs:v1",
      JSON.stringify([{ id: "x", jobNumber: "#0001", title: "t", context: "c", visitDate: "d", transcript: "t", report: { reportVersion: "1.0", summary: "s".repeat(20), findings: [], actionItems: [], materials: [], unclear: [] }, warnings: [], doneActionItemIds: [], createdAt: new Date().toISOString() }]),
    );

    const { result } = renderHook(() => useJobs());
    expect(result.current).toHaveLength(1);
    expect(result.current[0].id).toBe("x");
  });
});
