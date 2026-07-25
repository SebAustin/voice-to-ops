import { DUE_WINDOW_LABELS } from "@/lib/report/dueWindow";
import type { StructuredReport } from "@/lib/report/schema";

/**
 * The follow-up email — always the deterministic template (design/AI-QUALITY.md
 * §2.5, PLAN.md §1.1). No LLM call, no network, a pure function. The optional
 * LLM polish pass described in AI-QUALITY §2.5 is a build-week experiment
 * only and is not implemented here.
 */

export interface EmailMeta {
  siteLabel: string;
  visitDate: string;
}

export interface EmailDraft {
  subject: string;
  body: string;
}

export function renderEmail(report: StructuredReport, meta: EmailMeta): EmailDraft {
  const subject = `Site visit report — ${meta.siteLabel} — ${meta.visitDate}`;

  const lines: string[] = [];
  lines.push(report.summary);
  lines.push("");

  const criticalFindings = report.findings.filter((f) => f.severity === "critical");
  if (criticalFindings.length > 0) {
    lines.push("Immediate attention required:");
    for (const f of criticalFindings) lines.push(`- ${f.description}`);
    lines.push("");
  }

  lines.push(`Findings (${report.findings.length}):`);
  if (report.findings.length === 0) {
    lines.push("- No findings recorded on this visit.");
  } else {
    for (const f of report.findings) lines.push(`- [${f.severity} / ${f.category}] ${f.description}`);
  }
  lines.push("");

  lines.push("Recommended actions:");
  if (report.actionItems.length === 0) {
    lines.push("- None.");
  } else {
    for (const a of report.actionItems) lines.push(`- ${a.description} (${DUE_WINDOW_LABELS[a.dueWindow]})`);
  }
  lines.push("");

  if (report.materials.length > 0) {
    lines.push("Parts and materials required:");
    for (const m of report.materials) {
      const qty = m.quantity !== undefined ? ` x${m.quantity}` : "";
      lines.push(`- ${m.item}${qty}`);
    }
    lines.push("");
  }

  if (report.unclear.length > 0) {
    lines.push("Not determined on this visit:");
    for (const item of report.unclear) lines.push(`- ${item}`);
    lines.push("");
  }

  lines.push("Please reply to confirm how you would like to proceed.");

  return { subject, body: lines.join("\n") };
}
