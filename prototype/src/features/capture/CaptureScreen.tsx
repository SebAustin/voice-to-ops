"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { PipelineStepper } from "@/features/capture/PipelineStepper";
import { UploadDropzone } from "@/features/capture/UploadDropzone";
import { isRetryableErrorCode, useCapturePipeline } from "@/features/capture/useCapturePipeline";
import { saveJob } from "@/features/jobs/jobStore";
import type { Job } from "@/features/jobs/types";
import { TranscriptPanel } from "@/features/report/TranscriptPanel";
import { FIXTURES } from "@/lib/fixtures";
import type { Warning } from "@/lib/providers/types";
import type { Finding } from "@/lib/report/schema";
import "@/features/capture/capture.css";
import "@/features/report/report.css";

const DEMO_FIXTURE_IDS = [
  "hvac-001-rtu-critical",
  "hvac-002-routine-pm",
  "hvac-003-hypothetical-trap",
  "hvac-004-messy-lowinfo",
];

const SEVERITY_ORDER = ["critical", "major", "minor"] as const;

/** "1 critical · 2 major · 2 minor" (UX-SPEC §3 Screen 2) — omits zero counts. */
function severityBreakdownLabel(findings: Finding[]): string {
  const counts: Record<Finding["severity"], number> = { critical: 0, major: 0, minor: 0 };
  for (const finding of findings) counts[finding.severity] += 1;
  return SEVERITY_ORDER.filter((severity) => counts[severity] > 0)
    .map((severity) => `${counts[severity]} ${severity}`)
    .join(" · ");
}

/**
 * UX-SPEC §5.3b — "the report renders normally, but flagged." Before this
 * fix, the Review section (unlike `ReportView`/Job Detail after save) never
 * surfaced `state.warnings` at all, so a user could hit Save without ever
 * seeing that a finding's evidence failed grounding. Reuses the exact banner
 * text and `report-view__grounding-banner` class `ReportView` already uses
 * post-save, so the pre- and post-save warning presentation match.
 */
function reviewWarningBanner(warnings: Warning[]): string | null {
  if (warnings.some((w) => w.code === "grounding_description")) {
    return "Some findings could not be matched to the transcript.";
  }
  const ungroundedFindingCount = new Set(
    warnings.filter((w) => w.code === "grounding_evidence" && w.findingId).map((w) => w.findingId),
  ).size;
  if (ungroundedFindingCount === 0) return null;
  const plural = ungroundedFindingCount === 1 ? "" : "s";
  return `${ungroundedFindingCount} finding${plural} flagged: Unverified quote.`;
}

/**
 * New Job / Capture screen (UX-SPEC §3 Screen 2). Section 1 (source) and 2
 * (pipeline) are always visible; section 3 (review) mounts only once the
 * pipeline reaches `ready` or an error state.
 */
/** RH-4 — distinct copy for an exhausted call budget: never offered a
 * Retry (retrying would refuse identically until the process-wide counter
 * resets), and the title itself says what actually happened rather than
 * reusing the generic transcription/structuring failure title. */
const BUDGET_EXHAUSTED_TITLE = "Call budget exhausted.";
const BUDGET_EXHAUSTED_FALLBACK_MESSAGE =
  "This process has used its full model-call budget. Ask an operator to reset it (or restart the dev server) before trying again.";

export function CaptureScreen() {
  const router = useRouter();
  const { state, start, startWithFixture, startMalformedDemo, retryStructuring, retryTranscription, reset } =
    useCapturePipeline();
  const [rawOutputOpen, setRawOutputOpen] = useState(false);
  /** RM-5 — guards Save and both Retry buttons against a double-click/
   * double-Enter firing the same async action twice (duplicate saved jobs;
   * in live mode, a second billed call). Only one of these three actions is
   * ever visible at a time (`state.step` gates each panel), so one shared
   * flag is enough. */
  const [actionInFlight, setActionInFlight] = useState(false);

  const busy = state.step !== "idle" && state.step !== "ready" && !state.step.startsWith("error");
  const isBudgetExhausted = state.errorCode === "server_budget_exceeded";

  function handleSave() {
    if (actionInFlight) return;
    if (!state.report || !state.transcript) return;
    setActionInFlight(true);
    const fixture = state.fixtureId ? FIXTURES.find((f) => f.id === state.fixtureId) : undefined;
    const now = new Date();
    const job: Job = {
      id: `job-${now.getTime()}`,
      jobNumber: `#${String(now.getTime()).slice(-4)}`,
      title: fixture?.label ?? "New capture",
      context: "Captured just now",
      visitDate: now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      transcript: state.transcript,
      report: state.report,
      warnings: state.warnings,
      doneActionItemIds: [],
      createdAt: now.toISOString(),
    };
    saveJob(job);
    router.push(`/jobs/${job.id}`);
    // No reset of actionInFlight — navigating away unmounts this component.
  }

  async function handleRetryTranscription() {
    if (actionInFlight) return;
    setActionInFlight(true);
    try {
      await retryTranscription();
    } finally {
      setActionInFlight(false);
    }
  }

  async function handleRetryStructuring() {
    if (actionInFlight) return;
    setActionInFlight(true);
    try {
      await retryStructuring();
    } finally {
      setActionInFlight(false);
    }
  }

  const severityBreakdown = state.report && state.report.findings.length > 0 ? severityBreakdownLabel(state.report.findings) : "";
  const warningBanner = reviewWarningBanner(state.warnings);

  return (
    <main className="capture-screen">
      <section className="capture-screen__section">
        <h2 className="capture-screen__section-title">1. Source</h2>
        <div className="capture-screen__sources">
          <UploadDropzone onFileSelected={(file) => start(file)} disabled={busy} />
          <div className="demo-fixture-picker">
            <p className="upload-dropzone__hint">
              No live provider is wired up yet (mock mode) — pick a demo transcript instead:
            </p>
            <div className="demo-fixture-picker__list">
              {DEMO_FIXTURE_IDS.map((fixtureId) => {
                const fixture = FIXTURES.find((f) => f.id === fixtureId);
                return (
                  <Button
                    key={fixtureId}
                    variant="secondary"
                    disabled={busy}
                    onClick={() => startWithFixture(fixtureId)}
                  >
                    {fixture?.label ?? fixtureId}
                  </Button>
                );
              })}
            </div>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => startMalformedDemo("missing-key")}
            >
              Simulate malformed output (demo)
            </Button>
          </div>
        </div>
      </section>

      <section className="capture-screen__section">
        <h2 className="capture-screen__section-title">2. Pipeline</h2>
        <PipelineStepper step={state.step} />
      </section>

      {state.step === "error-transcribe" && (
        <section className="capture-screen__section">
          <div className="capture-screen__error-panel" role="alert">
            {isBudgetExhausted ? (
              <>
                <h3>{BUDGET_EXHAUSTED_TITLE}</h3>
                <p>{state.errorMessage ?? BUDGET_EXHAUSTED_FALLBACK_MESSAGE}</p>
              </>
            ) : (
              <>
                <h3>Transcription failed.</h3>
                {/* RH-2 — the server's actual reason (e.g. a guardrail
                    rejection's real message) renders here; the copy below is
                    only a fallback for a client-side network/parse failure
                    that never reached the server at all. */}
                <p>
                  {state.errorMessage ??
                    "We couldn't get a transcript from that audio. Check the file and try again, or switch to a text fixture."}
                </p>
              </>
            )}
            <div className="capture-screen__error-panel__actions">
              {!isBudgetExhausted && isRetryableErrorCode(state.errorCode) && (
                <Button variant="primary" onClick={handleRetryTranscription} disabled={actionInFlight}>
                  Retry
                </Button>
              )}
              <Button variant="secondary" onClick={reset} disabled={actionInFlight}>
                Choose different file
              </Button>
            </div>
          </div>
        </section>
      )}

      {state.step === "error-structure" && (
        <section className="capture-screen__section">
          <div className="capture-screen__error-panel" role="alert">
            {isBudgetExhausted ? (
              <>
                <h3>{BUDGET_EXHAUSTED_TITLE}</h3>
                <p>{state.errorMessage ?? BUDGET_EXHAUSTED_FALLBACK_MESSAGE}</p>
              </>
            ) : (
              <>
                <h3>The structured report didn&apos;t come back in the expected format.</h3>
                <p>
                  {state.errorMessage ??
                    "This is a validation error, not a lost transcript — your transcript is safe. Retry structuring, or view the raw model output below."}
                </p>
              </>
            )}
            <div className="capture-screen__error-panel__actions">
              {!isBudgetExhausted && isRetryableErrorCode(state.errorCode) && (
                <Button variant="primary" onClick={handleRetryStructuring} disabled={actionInFlight}>
                  Retry structuring
                </Button>
              )}
              {/* Always available: previously a non-retryable error-structure
                  code had no way out of this panel at all besides a reload. */}
              <Button variant="secondary" onClick={reset} disabled={actionInFlight}>
                Choose different file
              </Button>
              {state.rawOutput !== undefined && (
                <Button variant="ghost" onClick={() => setRawOutputOpen((v) => !v)}>
                  View raw output {rawOutputOpen ? "▴" : "▾"}
                </Button>
              )}
            </div>
            {rawOutputOpen && (
              <div className="capture-screen__raw-output">
                <pre>{state.rawOutput ?? "(no raw output captured)"}</pre>
              </div>
            )}
          </div>
        </section>
      )}

      {state.step === "ready" && state.report && state.transcript && (
        <section className="capture-screen__section">
          <h2 className="capture-screen__section-title">3. Review</h2>
          {warningBanner && (
            <p className="report-view__grounding-banner" role="status">
              {warningBanner}
            </p>
          )}
          <div className="report-view capture-screen__review">
            <div className="report-view__transcript">
              <TranscriptPanel transcript={state.transcript} />
            </div>
            <div className="report-view__report">
              <p className="capture-screen__review-summary">
                <span>Findings {state.report.findings.length}</span>
                <span>Action items {state.report.actionItems.length}</span>
                <span>Materials {state.report.materials.length}</span>
                <span>Unclear {state.report.unclear.length}</span>
              </p>
              {severityBreakdown && <p className="capture-screen__severity-breakdown">{severityBreakdown}</p>}
            </div>
          </div>
          <div className="capture-screen__actions">
            <Button variant="secondary" onClick={reset} disabled={actionInFlight}>
              Discard
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={actionInFlight}>
              Save Job
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}
