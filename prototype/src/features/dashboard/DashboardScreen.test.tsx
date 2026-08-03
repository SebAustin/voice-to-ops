import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardScreen } from "@/features/dashboard/DashboardScreen";
import { getJobsSnapshot, loadDemoJobs, resetDemoData } from "@/features/jobs/jobStore";

/**
 * RM-3 (reviews/2026-07-26-full-review.md) — "Reset demo data" destroyed
 * every job (including any user-captured ones) with no confirmation.
 * `next/navigation`'s `useRouter` is mocked since this component calls it
 * directly for the "+ New Job" navigation, never exercised here.
 */
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

beforeEach(() => {
  resetDemoData();
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DashboardScreen — RM-3: Reset demo data requires confirmation once there are jobs to lose", () => {
  it("does nothing when the confirmation is declined", async () => {
    loadDemoJobs();
    expect(getJobsSnapshot()).toHaveLength(4);
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const user = userEvent.setup();
    render(<DashboardScreen />);
    await user.click(screen.getByRole("button", { name: "Reset demo data" }));

    expect(window.confirm).toHaveBeenCalled();
    expect(getJobsSnapshot()).toHaveLength(4);
  });

  it("resets when the confirmation is accepted", async () => {
    loadDemoJobs();
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const user = userEvent.setup();
    render(<DashboardScreen />);
    await user.click(screen.getByRole("button", { name: "Reset demo data" }));

    expect(getJobsSnapshot()).toEqual([]);
  });

  it("never shows the Reset button (so never confirms) on the genuinely empty dashboard", () => {
    render(<DashboardScreen />);
    expect(screen.queryByRole("button", { name: "Reset demo data" })).not.toBeInTheDocument();
  });

  it("Load demo jobs on the empty dashboard never prompts — there is nothing to lose", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<DashboardScreen />);

    await user.click(screen.getByRole("button", { name: "Load demo jobs" }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(getJobsSnapshot()).toHaveLength(4);
  });
});
