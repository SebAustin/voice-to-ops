import type { Warning } from "@/lib/providers/types";
import type { ActionItem, DueWindow, Finding, StructuredReport } from "@/lib/report/schema";

/** UX-SPEC §8 microcopy — the only labels a `dueWindow` chip ever shows. */
export const DUE_WINDOW_LABELS: Record<DueWindow, string> = {
  immediate: "Immediate",
  within_24h: "Within 24 hours",
  within_7d: "This week",
  next_visit: "Next visit",
};

/** design/AI-QUALITY.md §1.6 step 2 — derive from the highest linked severity. */
const SEVERITY_DERIVED_WINDOW: Record<Finding["severity"], DueWindow> = {
  critical: "immediate",
  major: "within_7d",
  minor: "next_visit",
};

const SEVERITY_RANK: Record<Finding["severity"], number> = { critical: 3, major: 2, minor: 1 };

const highestSeverity = (findings: Finding[]): Finding["severity"] | undefined =>
  findings.reduce<Finding["severity"] | undefined>((worst, f) => {
    if (!worst || SEVERITY_RANK[f.severity] > SEVERITY_RANK[worst]) return f.severity;
    return worst;
  }, undefined);

/**
 * O-9 (design/AI-QUALITY.md §1.6, §4.2) — deterministic correction, scoped
 * narrowly. We cannot recover from the model's output alone whether a given
 * `dueWindow` came from an explicitly stated timeframe (§1.6 step 1, which we
 * must never overrule) or was supposed to be severity-derived (step 2). The
 * one case that is unambiguously wrong regardless of which rule applied is
 * `"immediate"` with no linked `critical` finding — `immediate` is only ever
 * produced by an explicit "now"/"before I leave" statement or by a critical
 * finding, and if neither is present the claim cannot be grounded. That is
 * the only correction made here; other windows are left as the model (or
 * fixture) reported them, since second-guessing them would require
 * information this function does not have.
 */
export function correctDueWindows(report: StructuredReport): { report: StructuredReport; warnings: Warning[] } {
  const findingsById = new Map(report.findings.map((f) => [f.id, f]));
  const warnings: Warning[] = [];

  const actionItems = report.actionItems.map((item): ActionItem => {
    if (item.dueWindow !== "immediate") return item;

    const linked = item.relatedFindingIds.map((id) => findingsById.get(id)).filter((f): f is Finding => f !== undefined);
    const hasCritical = linked.some((f) => f.severity === "critical");
    if (hasCritical || linked.length === 0) return item;

    // hasCritical is false here, so the severity-derived window is always
    // less urgent than the claimed "immediate" — this branch always corrects.
    const worst = highestSeverity(linked);
    const corrected = worst ? SEVERITY_DERIVED_WINDOW[worst] : "next_visit";

    warnings.push({
      code: "duewindow_corrected",
      message: "Adjusted to match the severity rule.",
      actionItemId: item.id,
    });
    return { ...item, dueWindow: corrected };
  });

  return { report: { ...report, actionItems }, warnings };
}
