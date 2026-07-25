import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadDemoJobs, resetDemoData } from "@/features/jobs/jobStore";
import { JobDetailScreen } from "@/features/report/JobDetailScreen";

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
