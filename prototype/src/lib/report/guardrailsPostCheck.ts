import { correctDueWindows } from "@/lib/report/dueWindow";
import { isDescriptionGrounded, isEvidenceGrounded } from "@/lib/report/grounding";
import type { StructuredReport } from "@/lib/report/schema";
import type { Warning } from "@/lib/providers/types";

/**
 * Non-blocking post-validation checks (design/AI-QUALITY.md §4.2), run in
 * PLAN.md §4.4's order: O-9 (dueWindow) -> O-10 (PII) -> O-7/O-8 (grounding).
 * A report only reaches this stage once it has already passed O-1..O-5, so
 * every check here WARNs rather than BLOCKs — the report always renders.
 */

const EMAIL_PATTERN = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
// Matches both a 7-digit local number ("555-0134") and a 10-digit number
// with area code ("555-123-4567"), the two shapes a dictated phone number
// is likely to take.
const PHONE_PATTERN = /\b(?:\d{3}[-.\s]){2}\d{4}\b|\b\d{3}[-.\s]\d{4}\b/g;
const HONORIFIC_NAME_PATTERN = /\b(?:Mr|Mrs|Ms|Dr)\.?\s+[A-Z][a-z]+\b/g;

const PII_PATTERNS = [EMAIL_PATTERN, PHONE_PATTERN, HONORIFIC_NAME_PATTERN];

function redactString(value: string): { value: string; hit: boolean } {
  let hit = false;
  let result = value;
  for (const pattern of PII_PATTERNS) {
    if (pattern.test(result)) {
      hit = true;
      result = result.replace(pattern, "[redacted]");
    }
    pattern.lastIndex = 0;
  }
  return { value: result, hit };
}

/** O-10 — scan every string field, redact to `[redacted]`, warn + (caller) log once per hit. */
export function redactPII(report: StructuredReport): { report: StructuredReport; warnings: Warning[] } {
  const warnings: Warning[] = [];

  const redactField = (value: string, context: string): string => {
    const { value: redacted, hit } = redactString(value);
    if (hit) {
      warnings.push({ code: "pii_redacted", message: `PII redacted in ${context}.` });
    }
    return redacted;
  };

  const findings = report.findings.map((f) => ({
    ...f,
    description: redactField(f.description, `finding ${f.id} description`),
    evidence: redactField(f.evidence, `finding ${f.id} evidence`),
    ...(f.location !== undefined ? { location: redactField(f.location, `finding ${f.id} location`) } : {}),
  }));
  const actionItems = report.actionItems.map((a) => ({
    ...a,
    description: redactField(a.description, `action item ${a.id} description`),
  }));
  const summary = redactField(report.summary, "summary");

  return { report: { ...report, summary, findings, actionItems }, warnings };
}

/** O-7 (per finding) + O-8 (report level) grounding warnings against the source transcript. */
export function groundingWarnings(report: StructuredReport, transcript: string): Warning[] {
  const warnings: Warning[] = [];

  const ungroundedEvidence = report.findings.filter((f) => !isEvidenceGrounded(f.evidence, transcript));
  for (const finding of ungroundedEvidence) {
    warnings.push({ code: "grounding_evidence", message: "Unverified quote", findingId: finding.id });
  }

  const anyDescriptionUngrounded = report.findings.some((f) => !isDescriptionGrounded(f.description, transcript));
  if (anyDescriptionUngrounded) {
    warnings.push({
      code: "grounding_description",
      message: "Some findings could not be matched to the transcript.",
    });
  }

  return warnings;
}

/**
 * Runs O-9 -> O-10 -> O-7/O-8 in order and returns the corrected report plus
 * every warning collected along the way.
 */
export function applyPostValidationChecks(
  report: StructuredReport,
  transcript: string,
): { report: StructuredReport; warnings: Warning[] } {
  const dueWindowResult = correctDueWindows(report);
  const piiResult = redactPII(dueWindowResult.report);
  const grounding = groundingWarnings(piiResult.report, transcript);

  return {
    report: piiResult.report,
    warnings: [...dueWindowResult.warnings, ...piiResult.warnings, ...grounding],
  };
}
