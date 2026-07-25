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
}

const SEVERITY_RANK: Record<Finding["severity"], number> = { critical: 3, major: 2, minor: 1 };

/**
 * UX-SPEC §3 Screen 3/3b — the actionable structured report. Findings are
 * grouped by severity: critical and major always expanded, minor collapsed
 * under a native `<details>` disclosure. Every field the schema defines
 * reaches this screen, including on a zero-finding report (Screen 3b),
 * where `UnclearPanel` carries the whole screen.
 */
export function ReportView({ report, transcript, warnings = [], doneActionItemIds, onToggleActionItem }: ReportViewProps) {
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
          <h3 id="summary-heading">Summary</h3>
          <p>{report.summary}</p>
        </section>

        <section aria-labelledby="findings-heading">
          <h3 id="findings-heading">Findings ({report.findings.length})</h3>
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
          <h3 id="action-items-heading">{actionItemsHeader}</h3>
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
          <h3 id="materials-heading">Materials ({report.materials.length})</h3>
          <MaterialsTable materials={report.materials} />
        </section>

        <UnclearPanel unclear={report.unclear} />
      </div>
    </div>
  );
}
