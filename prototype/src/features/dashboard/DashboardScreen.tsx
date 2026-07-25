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
  const handleLoadDemoJobs = () => loadDemoJobs();
  const handleReset = () => resetDemoData();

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
