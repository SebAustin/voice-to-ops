"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmailDraftPanel } from "@/features/email/EmailDraftPanel";
import "@/features/dashboard/dashboard.css";
import { ReportView } from "@/features/report/ReportView";
import { toggleActionItemDone } from "@/features/jobs/jobStore";
import { useJobs, useJobsHydrated } from "@/features/jobs/useJobs";
import type { Job } from "@/features/jobs/types";
import { renderEmail } from "@/lib/report/emailTemplate";

export type JobDetailViewState = "loading" | "not-found" | "ready";

/**
 * RL-1 — the job store is client-only and hydrates from `localStorage` in
 * an effect (`useJobs.ts`), so the very first render always sees an empty
 * store, before `hydrateFromStorage` has had a chance to run. Without a
 * distinct "loading" state, that first render collapsed straight to "not
 * found" for a job that genuinely exists — a real flash of a false message
 * on every direct link or refresh. Exported as a pure function so this
 * three-way branch is unit-testable without fighting React's effect timing
 * in a DOM test.
 */
export function jobDetailViewState(hydrated: boolean, job: Job | undefined): JobDetailViewState {
  if (!hydrated) return "loading";
  return job ? "ready" : "not-found";
}

/**
 * Job Detail / Report screen (UX-SPEC §3 Screen 3/3b). Focus moves to the
 * `<h1>` on mount (§6 — "focus never gets lost after an async state
 * change"). The email panel is a slide-over, not a route, so the report
 * stays visible/scrollable behind it.
 */
export function JobDetailScreen({ jobId }: { jobId: string }) {
  const jobs = useJobs();
  const hydrated = useJobsHydrated();
  const job = jobs.find((j) => j.id === jobId);
  const [emailOpen, setEmailOpen] = useState(false);
  const [savedToastVisible, setSavedToastVisible] = useState(true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!savedToastVisible) return;
    const timer = setTimeout(() => setSavedToastVisible(false), 4000);
    return () => clearTimeout(timer);
  }, [savedToastVisible]);

  const viewState = jobDetailViewState(hydrated, job);

  if (viewState === "loading") {
    return (
      <main className="dashboard-main">
        <p aria-live="polite">Loading…</p>
      </main>
    );
  }

  // Reaching here means `viewState` is "ready" — `jobDetailViewState` only
  // returns that when `job` is defined — but `!job` (not `viewState`) is
  // what TypeScript can actually narrow on for every access below.
  if (!job) {
    return (
      <main className="dashboard-main">
        <p>Job not found.</p>
        <Link href="/">← Dashboard</Link>
      </main>
    );
  }

  const emailDraft = renderEmail(job.report, { siteLabel: job.title, visitDate: job.visitDate });

  function handleCloseEmail() {
    setEmailOpen(false);
    emailButtonRef.current?.focus();
  }

  return (
    <>
      <header className="dashboard-header">
        <div className="dashboard-header__left">
          <Link href="/" className="dashboard-header__back">
            ← Dashboard
          </Link>
          <h1 ref={headingRef} tabIndex={-1} className="dashboard-header__title">
            {job.jobNumber} · {job.title}
          </h1>
        </div>
        <div className="dashboard-header__actions">
          <Button ref={emailButtonRef} variant="secondary" onClick={() => setEmailOpen(true)}>
            Draft Follow-up Email
          </Button>
        </div>
      </header>
      <main className="dashboard-main">
        <p className="dashboard-header__stat">
          {job.context} · {job.visitDate} · ● Ready
        </p>
        {savedToastVisible && (
          <p role="status" aria-live="polite" className="job-detail-toast">
            Job saved.
          </p>
        )}
        <ReportView
          report={job.report}
          transcript={job.transcript}
          warnings={job.warnings}
          doneActionItemIds={job.doneActionItemIds}
          onToggleActionItem={(actionItemId) => toggleActionItemDone(job.id, actionItemId)}
          // XH-1 — this component's own <h1> is the only heading above
          // ReportView's sections; without this they render as <h3>,
          // skipping straight past <h2> and breaking the heading outline.
          headingLevel={2}
        />
      </main>
      {emailOpen && <EmailDraftPanel draft={emailDraft} onClose={handleCloseEmail} />}
    </>
  );
}
