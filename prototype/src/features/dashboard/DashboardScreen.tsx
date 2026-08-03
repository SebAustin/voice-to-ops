"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import "./dashboard.css";
import { DashboardEmpty } from "@/features/dashboard/DashboardEmpty";
import { JobRow } from "@/features/dashboard/JobRow";
import { loadDemoJobs, resetDemoData } from "@/features/jobs/jobStore";
import { totalOpenActionCount } from "@/features/jobs/openActions";
import { useJobs } from "@/features/jobs/useJobs";

/**
 * Dashboard route (`/`). Starts genuinely empty (PLAN.md §4.5) — "Load demo
 * jobs" is the only way the four fixture jobs appear, so the empty state
 * stays a reachable, demonstrable screen.
 */
export function DashboardScreen() {
  const router = useRouter();
  const jobs = useJobs();

  const handleStartFirstJob = () => router.push("/jobs/new");

  /**
   * RM-3 — both actions replace the entire job list; "Load demo jobs" is
   * only reachable today when the dashboard is already empty (nothing to
   * lose), but "Reset demo data" is only shown once `jobs.length > 0` and
   * previously fired with no confirmation at all, silently destroying any
   * user-captured jobs alongside the seeded demo ones. `window.confirm` is
   * an acceptable, zero-dependency guard for a demo tool (per review
   * guidance) — it is skipped entirely when there is nothing to lose.
   */
  const handleLoadDemoJobs = () => {
    if (jobs.length > 0 && !window.confirm("Loading demo jobs will replace your current jobs. Continue?")) return;
    loadDemoJobs();
  };
  const handleReset = () => {
    if (jobs.length > 0 && !window.confirm("Reset demo data? This will remove all current jobs.")) return;
    resetDemoData();
  };

  return (
    <>
      <header className="dashboard-header">
        <div className="dashboard-header__left">
          <h1 className="dashboard-header__title">Voice-to-Ops</h1>
          <span className="dashboard-header__stat">
            {jobs.length} jobs · {totalOpenActionCount(jobs)} open actions
          </span>
        </div>
        <div className="dashboard-header__actions">
          {jobs.length > 0 && (
            <Button variant="ghost" onClick={handleReset}>
              Reset demo data
            </Button>
          )}
          <Button variant="primary" onClick={handleStartFirstJob}>
            + New Job
          </Button>
        </div>
      </header>
      <main className="dashboard-main">
        {jobs.length === 0 ? (
          <DashboardEmpty onStartFirstJob={handleStartFirstJob} onLoadDemoJobs={handleLoadDemoJobs} />
        ) : (
          <table className="job-table">
            <thead>
              <tr>
                <th scope="col">Job</th>
                <th scope="col">Status</th>
                <th scope="col">Severity</th>
                <th scope="col">Open actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <JobRow key={job.id} job={job} />
              ))}
            </tbody>
          </table>
        )}
      </main>
    </>
  );
}
