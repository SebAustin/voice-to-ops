import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadDemoJobs, resetDemoData } from "@/features/jobs/jobStore";
import { JobDetailScreen, jobDetailViewState } from "@/features/report/JobDetailScreen";
import type { Job } from "@/features/jobs/types";

beforeEach(() => {
  resetDemoData();
  window.localStorage.clear();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

describe("JobDetailScreen", () => {
  it("shows a not-found message for an unknown job id", () => {
    render(<JobDetailScreen jobId="does-not-exist" />);
    expect(screen.getByText("Job not found.")).toBeInTheDocument();
  });

  it("renders the job's report and a 'Job saved.' toast on mount", () => {
    loadDemoJobs();
    render(<JobDetailScreen jobId="hvac-001-rtu-critical" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Building B rooftop unit 3");
    expect(screen.getByText("Job saved.")).toBeInTheDocument();
    expect(screen.getByText("Findings (5)")).toBeInTheDocument();
  });

  it("XH-1 — no heading-level skip: ReportView's sections continue as <h2> siblings under the page's <h1>", () => {
    loadDemoJobs();
    render(<JobDetailScreen jobId="hvac-001-rtu-critical" />);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Summary" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /^Findings/ })).toBeInTheDocument();
    // The old h1 -> h3 skip must not exist anywhere on this screen.
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("opens the email draft panel and closing it returns focus to the trigger button", async () => {
    loadDemoJobs();
    const user = userEvent.setup();
    render(<JobDetailScreen jobId="hvac-001-rtu-critical" />);

    const trigger = screen.getByRole("button", { name: "Draft Follow-up Email" });
    await user.click(trigger);
    expect(screen.getByRole("heading", { name: "Follow-up email" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("heading", { name: "Follow-up email" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe("jobDetailViewState (RL-1 — distinguishes pre-hydration loading from a genuine not-found)", () => {
  const someJob = { id: "job-1" } as unknown as Job;

  it("is 'loading' before hydration, regardless of whether a matching job happens to already be present", () => {
    expect(jobDetailViewState(false, undefined)).toBe("loading");
    expect(jobDetailViewState(false, someJob)).toBe("loading");
  });

  it("is 'not-found' once hydrated when no matching job exists — never before hydration", () => {
    expect(jobDetailViewState(true, undefined)).toBe("not-found");
  });

  it("is 'ready' once hydrated when the job exists", () => {
    expect(jobDetailViewState(true, someJob)).toBe("ready");
  });
});
