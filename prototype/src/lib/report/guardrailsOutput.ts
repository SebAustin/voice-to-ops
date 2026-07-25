import { structuredReportSchema, type StructuredReport } from "@/lib/report/schema";
import type { PipelineErrorCode, Result } from "@/lib/providers/types";

/**
 * Output boundary guardrails (design/AI-QUALITY.md §4.2), run in the order
 * PLAN.md §4.4 mandates: **O-11 first** (a truncated response is a budget
 * failure, not a schema failure — diagnosing it as the latter would spend
 * the single repair on a prompt that cannot fix it), then O-1 -> O-2 -> O-3
 * -> O-4 -> O-5.
 *
 * **One deliberate reordering vs. the letter of that list.** PLAN.md orders
 * O-4 (null scan) *after* O-3 (schema validation). But `schema.ts`'s Zod
 * schemas are `.strictObject()` everywhere and none of the optional fields
 * are `.nullable()`, so Zod already rejects any `null` at O-3 before O-4
 * could ever see one — running O-4 after O-3 makes it permanently
 * unreachable dead code. This module instead runs the null scan on the
 * *parsed-but-not-yet-validated* JSON, between O-2 and O-3: it is
 * independently testable, gives a friendlier "found null at path X" message
 * than Zod's generic type error, and — being strictly redundant with O-3
 * whenever it does fire — never changes which reports pass or fail.
 */

export type OutputGuardrailStage = "O-11" | "O-1" | "O-2" | "O-3" | "O-4" | "O-5";

export interface OutputGuardrailFailure {
  stage: OutputGuardrailStage;
  code: PipelineErrorCode;
  message: string;
  issues?: string[];
  rawText: string;
  /** Whether this failure is worth spending the single repair attempt on. */
  retryable: boolean;
}

type OutputResult = Result<StructuredReport, OutputGuardrailFailure>;

/** O-1 — strip fences, take the first balanced `{...}` span. Never regex-repairs contents. */
export function extractJson(rawText: string): string | undefined {
  const withoutFences = rawText.replace(/```(?:json)?/gi, "");
  const start = withoutFences.indexOf("{");
  if (start === -1) return undefined;

  let depth = 0;
  for (let i = start; i < withoutFences.length; i += 1) {
    const char = withoutFences[i];
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) return withoutFences.slice(start, i + 1);
    }
  }
  return undefined;
}

/** Walks a parsed value and collects the dotted paths of every literal `null`. */
export function findNullPaths(value: unknown, path = ""): string[] {
  if (value === null) return [path || "(root)"];
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findNullPaths(item, path ? `${path}[${i}]` : `[${i}]`));
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, v]) =>
      findNullPaths(v, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

const PLACEHOLDER_VALUES = new Set(["unknown", "n/a", "na", "tbd", "none", "not specified", "not applicable"]);
const PLACEHOLDER_BRACKET = /^<.*>$/;

/** O-5 — case-insensitive whole-value match against known placeholder strings. */
export function findPlaceholderPaths(value: unknown, path = ""): string[] {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (PLACEHOLDER_VALUES.has(normalized) || PLACEHOLDER_BRACKET.test(value.trim())) {
      return [path || "(root)"];
    }
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findPlaceholderPaths(item, path ? `${path}[${i}]` : `[${i}]`));
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, v]) =>
      findPlaceholderPaths(v, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

function fail(stage: OutputGuardrailStage, code: PipelineErrorCode, message: string, rawText: string, issues?: string[]): OutputResult {
  return { ok: false, error: { stage, code, message, rawText, issues, retryable: true } };
}

export interface RunOutputChecksInput {
  rawText: string;
  finishReason: "stop" | "length";
}

/**
 * The full O-11 -> O-1 -> O-2 -> O-3 -> O-4 -> O-5 pipeline for a single
 * model attempt. Callers (mock/live structurers) decide whether a failure
 * here is worth the one repair call PLAN.md §4.4 budgets.
 */
export function runOutputChecks({ rawText, finishReason }: RunOutputChecksInput): OutputResult {
  if (finishReason === "length") {
    return fail("O-11", "truncated_output", "The model's reply was truncated before it finished.", rawText);
  }

  const extracted = extractJson(rawText);
  if (extracted === undefined) {
    return fail("O-1", "json_extraction_failed", "No JSON object found in the model's reply.", rawText);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extracted);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "invalid JSON";
    return fail("O-2", "json_parse_failed", `The model's reply was not valid JSON: ${detail}`, rawText);
  }

  const nullPaths = findNullPaths(parsed);
  if (nullPaths.length > 0) {
    return fail(
      "O-4",
      "null_value_found",
      `Found null at: ${nullPaths.join(", ")}. Omit the key instead of using null.`,
      rawText,
      nullPaths.map((p) => `${p}: must not be null`),
    );
  }

  const validation = structuredReportSchema.safeParse(parsed);
  if (!validation.success) {
    const issues = validation.error.issues
      .slice(0, 10)
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    return fail("O-3", "schema_validation_failed", "The report did not match the required schema.", rawText, issues);
  }

  const placeholderPaths = findPlaceholderPaths(validation.data);
  if (placeholderPaths.length > 0) {
    return fail(
      "O-5",
      "placeholder_value_found",
      `Found a placeholder value at: ${placeholderPaths.join(", ")}. Omit the key instead.`,
      rawText,
      placeholderPaths.map((p) => `${p}: placeholder value not allowed`),
    );
  }

  return { ok: true, value: validation.data };
}
