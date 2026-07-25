import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardEmpty } from "./DashboardEmpty";

describe("DashboardEmpty", () => {
  it("renders the genuine first-run copy from UX-SPEC §5.1", () => {
    render(<DashboardEmpty onStartFirstJob={() => {}} onLoadDemoJobs={() => {}} />);

    expect(screen.getByText("No jobs yet.")).toBeInTheDocument();
    expect(
      screen.getByText("Dictate a site note and get a structured report in under a minute."),
    ).toBeInTheDocument();
  });

  it("calls onStartFirstJob when the primary CTA is activated", async () => {
    const user = userEvent.setup();
    const onStartFirstJob = vi.fn();
    render(<DashboardEmpty onStartFirstJob={onStartFirstJob} onLoadDemoJobs={() => {}} />);

    await user.click(screen.getByRole("button", { name: "Start your first job" }));

    expect(onStartFirstJob).toHaveBeenCalledOnce();
  });

  it("calls onLoadDemoJobs when the secondary action is activated", async () => {
    const user = userEvent.setup();
    const onLoadDemoJobs = vi.fn();
    render(<DashboardEmpty onStartFirstJob={() => {}} onLoadDemoJobs={onLoadDemoJobs} />);

    await user.click(screen.getByRole("button", { name: "Load demo jobs" }));

    expect(onLoadDemoJobs).toHaveBeenCalledOnce();
  });
});
