"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { SeverityBadge } from "@/features/report/SeverityBadge";
import { openActionCount, worstSeverity } from "@/features/jobs/openActions";
import type { Job } from "@/features/jobs/types";

/**
 * UX-SPEC §7 JobRow — the whole row is a click target; keyboard users reach
 * it via the title link. The zero-findings treatment ("– No findings",
 * `aria-label="No findings recorded"`) is deliberately distinct from a
 * `processing` row's "—" (`aria-label="Severity pending"`) — "we found
 * nothing" and "we haven't looked yet" are opposite claims (Round 3).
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
