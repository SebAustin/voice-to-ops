"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmailDraftPanel } from "@/features/email/EmailDraftPanel";
import "@/features/dashboard/dashboard.css";
import { ReportView } from "@/features/report/ReportView";
import { toggleActionItemDone } from "@/features/jobs/jobStore";
import { useJobs } from "@/features/jobs/useJobs";
import { renderEmail } from "@/lib/report/emailTemplate";

/**
 * Job Detail / Report screen (UX-SPEC §3 Screen 3/3b). Focus moves to the
 * `<h1>` on mount (§6 — "focus never gets lost after an async state
 * change"). The email panel is a slide-over, not a route, so the report
 * stays visible/scrollable behind it.
 */
export function JobDetailScreen({ jobId }: { jobId: string }) {
  const jobs = useJobs();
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
        />
      </main>
      {emailOpen && <EmailDraftPanel draft={emailDraft} onClose={handleCloseEmail} />}
    </>
  );
}
