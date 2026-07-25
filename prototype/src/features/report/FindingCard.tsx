import { CategoryChip } from "@/features/report/CategoryChip";
import { EvidenceQuote } from "@/features/report/EvidenceQuote";
import { SeverityBadge } from "@/features/report/SeverityBadge";
import type { Finding } from "@/lib/report/schema";

interface FindingCardProps {
  finding: Finding;
  /** UX-SPEC §5.3b — a grounding check (O-7) failed for this finding. */
  ungrounded?: boolean;
}

/**
 * UX-SPEC §7 — reading order: description (what) -> severity badge (how
 * bad) -> category chip (what kind) -> evidence quote (the proof).
 */
export function FindingCard({ finding, ungrounded = false }: FindingCardProps) {
  return (
    <li className="finding-card">
      <p className="finding-card__description">{finding.description}</p>
      <div className="finding-card__meta">
        <SeverityBadge severity={finding.severity} />
        <CategoryChip category={finding.category} />
        {ungrounded && <span className="finding-card__unverified">Unverified quote</span>}
      </div>
      <EvidenceQuote evidence={finding.evidence} />
    </li>
  );
}
