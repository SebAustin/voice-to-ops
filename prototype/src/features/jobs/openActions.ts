import type { Job } from "@/features/jobs/types";
import type { ActionItem, Severity } from "@/lib/report/schema";

const SEVERITY_RANK: Record<Severity, number> = { critical: 3, major: 2, minor: 1 };

export function openActionItems(job: Job): ActionItem[] {
  const done = new Set(job.doneActionItemIds);
  return job.report.actionItems.filter((item) => !done.has(item.id));
}

export function openActionCount(job: Job): number {
  return openActionItems(job).length;
}

export function doneActionCount(job: Job): number {
  return job.report.actionItems.length - openActionCount(job);
}

export function totalOpenActionCount(jobs: Job[]): number {
  return jobs.reduce((sum, job) => sum + openActionCount(job), 0);
}

/**
 * The worst (highest-ranked) severity among a job's findings, or `undefined`
 * when the job has zero findings — UX-SPEC §3 Screen 1's "– No findings"
 * treatment is only correct for that explicit `undefined` case, never for a
 * missing/loading value (which is the separate "severity pending" state).
 */
export function worstSeverity(job: Job): Severity | undefined {
  return job.report.findings.reduce<Severity | undefined>((worst, f) => {
    if (!worst || SEVERITY_RANK[f.severity] > SEVERITY_RANK[worst]) return f.severity;
    return worst;
  }, undefined);
}
