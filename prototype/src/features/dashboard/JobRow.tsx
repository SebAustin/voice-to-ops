"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { SeverityBadge } from "@/features/report/SeverityBadge";
import { openActionCount, worstSeverity } from "@/features/jobs/openActions";
import type { Job } from "@/features/jobs/types";

/**
 * UX-SPEC §7 JobRow — the whole row is a click target; keyboard users reach
 * it via the title link. The zero-findings treatment ("– No findings",
 * `aria-label="No findings recorded"`) intentionally reads "we looked and
 * found nothing" rather than a blank cell, which would read as "unknown."
 *
 * There is deliberately no in-flight/"processing" row rendering here:
 * `Job` has no processing status and `saveJob` only ever adds a fully-ready
 * job, so no code path produces a dashboard row awaiting transcription or
 * structuring — that state is out of scope for this demo (a "Severity
 * pending" treatment remains documented in UX-SPEC as native.builder-entry
 * guidance only).
 */
export function JobRow({ job }: { job: Job }) {
  const router = useRouter();
  const severity = worstSeverity(job);
  const openCount = openActionCount(job);

  function handleRowClick() {
    router.push(`/jobs/${job.id}`);
  }

  return (
    <tr className="job-row" onClick={handleRowClick}>
      <td>
        <Link href={`/jobs/${job.id}`} className="job-row__title" onClick={(e) => e.stopPropagation()}>
          <span className="job-row__number">{job.jobNumber}</span>
          {job.title}
        </Link>
        <span className="job-row__context">{job.context}</span>
      </td>
      <td className="job-row__status">● Ready</td>
      <td>
        {severity ? (
          <SeverityBadge severity={severity} />
        ) : (
          <span className="job-row__no-findings" aria-label="No findings recorded">
            – No findings
          </span>
        )}
      </td>
      <td>
        <span className={`job-row__open-count${openCount === 0 ? " job-row__open-count--zero" : ""}`}>
          {openCount}
        </span>
      </td>
    </tr>
  );
}
