/**
 * Public entry point for the report guardrails (design/AI-QUALITY.md §4,
 * PLAN.md §4.4). Split into three cohesive modules that this file
 * re-exports, keeping each under the house 400-line file-size limit while
 * `guardrails.ts` stays the single owner of I-1..I-6 and O-1..O-10, per
 * PLAN.md M2. **I-7 is not here** — it belongs solely to
 * `src/lib/providers/httpClient.ts` (M5).
 */

export {
  MAX_TRANSCRIPT_CHARS,
  MIN_TRANSCRIPT_CHARS,
  cleanTranscript,
  applyInputGuardrails,
  type InputGuardrailFailure,
} from "@/lib/report/guardrailsInput";

export {
  extractJson,
  findNullPaths,
  findPlaceholderPaths,
  runOutputChecks,
  type OutputGuardrailStage,
  type OutputGuardrailFailure,
  type RunOutputChecksInput,
} from "@/lib/report/guardrailsOutput";

export {
  redactPII,
  groundingWarnings,
  applyPostValidationChecks,
} from "@/lib/report/guardrailsPostCheck";
