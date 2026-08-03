import type { StructuredReport } from "@/lib/report/schema";

/**
 * The load-bearing contracts (PLAN.md §4.2). Expected failures are values,
 * not exceptions: the UI renders distinct outcomes for a transcription
 * error, a malformed-output error, and a validated-with-warnings report, and
 * a thrown error would collapse that distinction. Only programmer errors
 * throw.
 */
export type Result<T, E = PipelineError> = { ok: true; value: T } | { ok: false; error: E };

export type PipelineErrorCode =
  | "transcript_too_long"
  | "transcript_too_short"
  | "transcript_not_alphabetic"
  | "truncated_output"
  | "json_extraction_failed"
  | "json_parse_failed"
  | "schema_validation_failed"
  | "null_value_found"
  | "placeholder_value_found"
  | "no_fixture_matched"
  | "resume_unsupported_in_mock"
  | "not_implemented"
  | "invalid_request"
  | "server_budget_exceeded"
  | "transcription_failed"
  | "transcription_timeout"
  | "structuring_failed"
  | "config_error";

/**
 * A pipeline-level failure. `stage` names the guardrail id (e.g. `"O-3"`)
 * that tripped, for logging and for the malformed-output panel's "view raw
 * output" affordance. `retryable` tells the caller whether a single repair
 * attempt is worth spending (PLAN.md §4.4's 2-call cap).
 */
export interface PipelineError {
  code: PipelineErrorCode;
  message: string;
  stage?: string;
  rawText?: string;
  issues?: string[];
  retryable?: boolean;
  /** Set when a Speechmatics job was already submitted before the failure — lets the
   * caller resume by id instead of resubmitting the audio (PLAN.md §4.7). */
  jobId?: string;
}

export type WarningCode =
  | "grounding_evidence"
  | "grounding_description"
  | "pii_redacted"
  | "duewindow_corrected";

export interface Warning {
  code: WarningCode;
  message: string;
  findingId?: string;
  actionItemId?: string;
}

export type TranscribeInput =
  | { kind: "fixture"; fixtureId: string }
  | { kind: "audio"; bytes: Uint8Array; mimeType: string; filename: string }
  | { kind: "resume"; jobId: string };

export interface TranscribeOutput {
  transcript: string;
  jobId?: string;
  provider: "mock" | "speechmatics";
  ms: number;
}

export interface TranscribeOptions {
  /** RM-11 — when the client aborts (e.g. tab closed mid-transcription),
   * the live adapter uses this to best-effort cancel an in-flight
   * Speechmatics job rather than billing it to completion for nothing.
   * Ignored by the mock adapter. */
  signal?: AbortSignal;
}

export interface Transcriber {
  transcribe(input: TranscribeInput, options?: TranscribeOptions): Promise<Result<TranscribeOutput>>;
}

export interface StructureInput {
  transcript: string;
  fixtureId?: string;
}

export interface StructureOutput {
  report: StructuredReport;
  calls: 1 | 2;
  warnings: Warning[];
  ms: number;
}

export interface Structurer {
  structure(input: StructureInput): Promise<Result<StructureOutput>>;
}
