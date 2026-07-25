"use client";

import "./dashboard.css";
import { DashboardEmpty } from "@/features/dashboard/DashboardEmpty";

/**
 * Dashboard route (`/`). M1 scaffold: renders only the genuine empty state
 * (UX-SPEC §5.1) so there is something real for the Playwright smoke to
 * assert against. The job store, job list, and capture pipeline are M2/M3
 * work (PLAN.md §8).
 */
export function DashboardScreen() {
  // Wired to the real job store / capture pipeline in M2/M3 — no-ops for now.
  const handleStartFirstJob = () => {};
  const handleLoadDemoJobs = () => {};

  return (
    <>
      <header className="dashboard-header">
        <h1 className="dashboard-header__title">Voice-to-Ops</h1>
        <span className="dashboard-header__stat">0 jobs · 0 open actions</span>
      </header>
      <main className="dashboard-main">
        <DashboardEmpty
          onStartFirstJob={handleStartFirstJob}
          onLoadDemoJobs={handleLoadDemoJobs}
        />
      </main>
    </>
  );
}
