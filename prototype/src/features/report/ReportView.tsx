import { ActionItemRow } from "@/features/report/ActionItemRow";
import { FindingCard } from "@/features/report/FindingCard";
import { MaterialsTable } from "@/features/report/MaterialsTable";
import { TranscriptPanel } from "@/features/report/TranscriptPanel";
import { UnclearPanel } from "@/features/report/UnclearPanel";
import "@/features/report/report.css";
import type { Warning } from "@/lib/providers/types";
import type { Finding, StructuredReport } from "@/lib/report/schema";

interface ReportViewProps {
  report: StructuredReport;
  transcript: string;
  warnings?: Warning[];
  doneActionItemIds: string[];
  onToggleActionItem: (actionItemId: string) => void;
  /** XH-1 (reviews/2026-07-26-full-review.md) — the section headings below
   * (Summary/Findings/Action items/Materials, plus `UnclearPanel`'s) must
   * continue the caller's heading outline with no skipped level.
   * `JobDetailScreen` nests this directly under its own `<h1>` and must
   * pass 2; the default (3) matches the historical behavior for any caller
   * that itself wraps this under its own `<h2>`. */
  headingLevel?: 2 | 3;
}

const SEVERITY_RANK: Record<Finding["severity"], number> = { critical: 3, major: 2, minor: 1 };

/**
 * UX-SPEC §3 Screen 3/3b — the actionable structured report. Findings are
 * grouped by severity: critical and major always expanded, minor collapsed
 * under a native `<details>` disclosure. Every field the schema defines
 * reaches this screen, including on a zero-finding report (Screen 3b),
 * where `UnclearPanel` carries the whole screen.
 */
export function ReportView({
  report,
  transcript,
  warnings = [],
  doneActionItemIds,
  onToggleActionItem,
  headingLevel = 3,
}: ReportViewProps) {
  const HeadingTag = headingLevel === 2 ? "h2" : "h3";
  const sorted = [...report.findings].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const expandedFindings = sorted.filter((f) => f.severity !== "minor");
  const minorFindings = sorted.filter((f) => f.severity === "minor");

  const ungroundedFindingIds = new Set(
    warnings.filter((w) => w.code === "grounding_evidence" && w.findingId).map((w) => w.findingId),
  );
  const hasDescriptionWarning = warnings.some((w) => w.code === "grounding_description");

  const doneCount = doneActionItemIds.length;
  const openCount = report.actionItems.length - doneCount;
  const actionItemsHeader =
    doneCount > 0 ? `Action items (${openCount} open · ${doneCount} done)` : `Action items (${openCount} open)`;

  return (
    <div className="report-view">
      <div className="report-view__transcript">
        <TranscriptPanel transcript={transcript} />
      </div>

      <div className="report-view__report">
        {hasDescriptionWarning && (
          <p className="report-view__grounding-banner" role="status">
            Some findings could not be matched to the transcript.
          </p>
        )}

        <section aria-labelledby="summary-heading">
          <HeadingTag id="summary-heading">Summary</HeadingTag>
          <p>{report.summary}</p>
        </section>

        <section aria-labelledby="findings-heading">
          <HeadingTag id="findings-heading">Findings ({report.findings.length})</HeadingTag>
          {report.findings.length === 0 ? (
            <p className="report-view__empty">No findings recorded on this visit.</p>
          ) : (
            <>
              <ul className="finding-list">
                {expandedFindings.map((finding) => (
                  <FindingCard key={finding.id} finding={finding} ungrounded={ungroundedFindingIds.has(finding.id)} />
                ))}
              </ul>
              {minorFindings.length > 0 && (
                <details className="finding-list__minor-disclosure">
                  <summary>+{minorFindings.length} more, minor severity</summary>
                  <ul className="finding-list">
                    {minorFindings.map((finding) => (
                      <FindingCard key={finding.id} finding={finding} ungrounded={ungroundedFindingIds.has(finding.id)} />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>

        <section aria-labelledby="action-items-heading">
          <HeadingTag id="action-items-heading">{actionItemsHeader}</HeadingTag>
          {report.actionItems.length === 0 ? (
            <p className="report-view__empty">No action items.</p>
          ) : (
            <ul className="action-item-list">
              {report.actionItems.map((item) => (
                <ActionItemRow
                  key={item.id}
                  actionItem={item}
                  done={doneActionItemIds.includes(item.id)}
                  onToggle={onToggleActionItem}
                />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="materials-heading">
          <HeadingTag id="materials-heading">Materials ({report.materials.length})</HeadingTag>
          <MaterialsTable materials={report.materials} />
        </section>

        <UnclearPanel unclear={report.unclear} headingLevel={headingLevel} />
      </div>
    </div>
  );
}
