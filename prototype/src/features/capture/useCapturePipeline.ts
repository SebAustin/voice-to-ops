"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { inferFixtureIdFromFilename } from "@/lib/fixtures/inferFixtureId";
import type { PipelineErrorCode, Warning } from "@/lib/providers/types";
import type { StructuredReport } from "@/lib/report/schema";
import { isUnsupportedUploadType, MAX_UPLOAD_BYTES, unsupportedUploadTypeMessage, uploadSizeLimitMessage } from "@/lib/uploadLimits";

/**
 * Drives the 4-step pipeline (PLAN.md §4.4): upload -> transcribing ->
 * structuring -> ready, or one of two distinct error states (UX-SPEC
 * §5.3). The client orchestrates two sequential `fetch` calls; there is no
 * SSE — two request lifecycles map exactly onto the four steps.
 */

export type PipelineStep =
  | "idle"
  | "uploading"
  | "transcribing"
  | "structuring"
  | "ready"
  | "error-transcribe"
  | "error-structure";

/**
 * RH-2/RH-4 (reviews/2026-07-26-full-review.md) — error codes that will
 * fail identically on a retry, because the failure is a deterministic
 * property of the same input being resent, not a transient condition:
 * guardrail rejections on the same transcript, a mock-mode lookup miss on
 * the same fixture id, a malformed request, and a server misconfiguration.
 * `server_budget_exceeded` is handled separately (never retryable, and with
 * its own distinct "call budget exhausted" copy — see `isRetryableErrorCode`).
 */
export const NON_RETRYABLE_ERROR_CODES: ReadonlySet<PipelineErrorCode> = new Set([
  "transcript_too_long",
  "transcript_too_short",
  "transcript_not_alphabetic",
  "no_fixture_matched",
  "resume_unsupported_in_mock",
  "invalid_request",
  "config_error",
]);

export function isRetryableErrorCode(code: PipelineErrorCode | undefined): boolean {
  if (code === "server_budget_exceeded") return false;
  if (code === undefined) return true;
  return !NON_RETRYABLE_ERROR_CODES.has(code);
}

interface PipelineState {
  step: PipelineStep;
  fixtureId?: string;
  filename?: string;
  /** Retained so `retryTranscription` can resend the same bytes without re-prompting the user. */
  file?: File;
  /** Set once a live Speechmatics submission succeeds — enables resume-not-resubmit retries (PLAN §4.7). */
  jobId?: string;
  transcript?: string;
  report?: StructuredReport;
  warnings: Warning[];
  errorMessage?: string;
  /** RH-2 — carried through so the UI can render the server's actual reason
   * (e.g. "Transcript too long…") instead of a fixed generic string, and so
   * `isRetryableErrorCode` can decide whether Retry is even offered. */
  errorCode?: PipelineErrorCode;
  rawOutput?: string;
}

type Action =
  | { type: "START"; filename: string; file?: File }
  | { type: "TRANSCRIBE_START"; fixtureId: string }
  | { type: "TRANSCRIBE_OK"; transcript: string; jobId?: string }
  | { type: "TRANSCRIBE_ERR"; message: string; jobId?: string; code?: PipelineErrorCode }
  | { type: "STRUCTURE_START" }
  | { type: "STRUCTURE_OK"; report: StructuredReport; warnings: Warning[] }
  | { type: "STRUCTURE_ERR"; message: string; rawOutput?: string; code?: PipelineErrorCode }
  | { type: "RESET" };

const initialState: PipelineState = { step: "idle", warnings: [] };

function reducer(state: PipelineState, action: Action): PipelineState {
  switch (action.type) {
    case "START":
      return { step: "uploading", filename: action.filename, file: action.file, warnings: [] };
    case "TRANSCRIBE_START":
      return { ...state, step: "transcribing", fixtureId: action.fixtureId };
    case "TRANSCRIBE_OK":
      return { ...state, step: "structuring", transcript: action.transcript, jobId: action.jobId ?? state.jobId };
    case "TRANSCRIBE_ERR":
      return {
        ...state,
        step: "error-transcribe",
        errorMessage: action.message,
        errorCode: action.code,
        jobId: action.jobId ?? state.jobId,
      };
    case "STRUCTURE_START":
      return { ...state, step: "structuring" };
    case "STRUCTURE_OK":
      return { ...state, step: "ready", report: action.report, warnings: action.warnings };
    case "STRUCTURE_ERR":
      return { ...state, step: "error-structure", errorMessage: action.message, errorCode: action.code, rawOutput: action.rawOutput };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

/** Browser-side base64 encoding, chunked to stay well under call-stack/argument limits for large files. */
async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const CHUNK_SIZE = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return btoa(binary);
}

/**
 * RH-5 — reject an oversized or unsupported file on `file.size`/extension
 * alone, before any byte is read. Without this, the browser would
 * base64-encode the entire file into memory (a 400 MB `.wav` becomes ~2 GB
 * of base64 text) only for the server to reject it after the fact — a
 * client-side OOM risk for no benefit. Mirrors the server's exact
 * predicate (`@/lib/uploadLimits`, shared by both).
 */
function validateUploadOrNull(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) return uploadSizeLimitMessage();
  const mimeType = file.type || "audio/wav"; // same fallback used when actually building the request body
  if (isUnsupportedUploadType(file.name, mimeType)) return unsupportedUploadTypeMessage();
  return null;
}

interface TranscribeErrorShape {
  message: string;
  rawText?: string;
  jobId?: string;
  code?: PipelineErrorCode;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * RH-1 — previously had no failure path at all: a rejected `fetch` (offline,
 * DNS failure, connection reset) or a non-JSON body (a proxy's HTML error
 * page) threw uncaught out of this function. Since every caller only ever
 * awaits it inside an async action with no surrounding try/catch, that
 * exception became an unhandled rejection and the pipeline stuck on
 * whichever step it was mid-flight on (usually "transcribing") — every
 * control disabled, with a full page reload as the only way out. Both
 * failure modes now resolve to an ordinary `{ ok: false }` Result instead.
 */
async function postJson<T>(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<{ ok: true; value: T } | { ok: false; error: TranscribeErrorShape }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: { message: "Cancelled." } };
    }
    return { ok: false, error: { message: "Network error — check your connection and try again." } };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return { ok: false, error: { message: "The server returned an unexpected response. Please try again." } };
  }

  if (isRecord(json) && json.ok === true && "value" in json) {
    return { ok: true, value: json.value as T };
  }

  const errorField = isRecord(json) && isRecord(json.error) ? json.error : undefined;
  return {
    ok: false,
    error: {
      message: typeof errorField?.message === "string" ? errorField.message : "Request failed.",
      rawText: typeof errorField?.rawText === "string" ? errorField.rawText : undefined,
      jobId: typeof errorField?.jobId === "string" ? errorField.jobId : undefined,
      code: typeof errorField?.code === "string" ? (errorField.code as PipelineErrorCode) : undefined,
    },
  };
}

export function useCapturePipeline() {
  const [state, dispatch] = useReducer(reducer, initialState);

  /**
   * RM-6 — one `AbortController` per hook instance, aborted on unmount so an
   * in-flight `fetch` doesn't keep running (and doesn't dispatch into a
   * gone component) after the user navigates away mid-transcription or
   * mid-structuring — previously nothing cancelled that request at all.
   */
  const abortControllerRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    return () => controller.abort();
  }, []);

  const runStructuring = useCallback(async (transcript: string, fixtureId?: string) => {
    dispatch({ type: "STRUCTURE_START" });
    const result = await postJson<{ report: StructuredReport; warnings: Warning[] }>(
      "/api/structure",
      { transcript, fixtureId },
      abortControllerRef.current?.signal,
    );
    if (result.ok) {
      dispatch({ type: "STRUCTURE_OK", report: result.value.report, warnings: result.value.warnings });
    } else {
      dispatch({ type: "STRUCTURE_ERR", message: result.error.message, rawOutput: result.error.rawText, code: result.error.code });
    }
  }, []);

  const start = useCallback(
    async (file: File) => {
      dispatch({ type: "START", filename: file.name, file });

      const uploadError = validateUploadOrNull(file);
      if (uploadError) {
        dispatch({ type: "TRANSCRIBE_ERR", message: uploadError, code: "invalid_request" });
        return;
      }

      const fixtureId = inferFixtureIdFromFilename(file.name);
      dispatch({ type: "TRANSCRIBE_START", fixtureId });

      const audioBase64 = await fileToBase64(file);
      const result = await postJson<{ transcript: string; jobId?: string }>(
        "/api/transcribe",
        { kind: "audio", filename: file.name, mimeType: file.type || "audio/wav", audioBase64 },
        abortControllerRef.current?.signal,
      );
      if (!result.ok) {
        dispatch({ type: "TRANSCRIBE_ERR", message: result.error.message, jobId: result.error.jobId, code: result.error.code });
        return;
      }
      dispatch({ type: "TRANSCRIBE_OK", transcript: result.value.transcript, jobId: result.value.jobId });
      await runStructuring(result.value.transcript, fixtureId);
    },
    [runStructuring],
  );

  const startWithFixture = useCallback(
    async (fixtureId: string) => {
      dispatch({ type: "START", filename: `${fixtureId}.txt` });
      dispatch({ type: "TRANSCRIBE_START", fixtureId });

      const result = await postJson<{ transcript: string }>(
        "/api/transcribe",
        { kind: "fixture", fixtureId },
        abortControllerRef.current?.signal,
      );
      if (!result.ok) {
        dispatch({ type: "TRANSCRIBE_ERR", message: result.error.message, code: result.error.code });
        return;
      }
      dispatch({ type: "TRANSCRIBE_OK", transcript: result.value.transcript });
      await runStructuring(result.value.transcript, fixtureId);
    },
    [runStructuring],
  );

  const retryStructuring = useCallback(async () => {
    if (!state.transcript) return;
    await runStructuring(state.transcript, state.fixtureId);
  }, [runStructuring, state.transcript, state.fixtureId]);

  /**
   * UX-SPEC §5.3 — the transcription-failed panel offers both [Retry] and
   * [Choose different file]; this is [Retry]. In live mode, once a
   * Speechmatics job was already submitted (`state.jobId` set), this
   * resumes that job instead of resubmitting the audio (PLAN.md §4.7 — a
   * resubmit would double-bill a job that may have already finished). In
   * mock mode `jobId` is never set, so this simply re-runs the same input.
   */
  const retryTranscription = useCallback(async () => {
    if (state.jobId) {
      dispatch({ type: "TRANSCRIBE_START", fixtureId: state.fixtureId ?? "" });
      const result = await postJson<{ transcript: string; jobId?: string }>(
        "/api/transcribe",
        { kind: "resume", jobId: state.jobId },
        abortControllerRef.current?.signal,
      );
      if (!result.ok) {
        dispatch({
          type: "TRANSCRIBE_ERR",
          message: result.error.message,
          jobId: result.error.jobId ?? state.jobId,
          code: result.error.code,
        });
        return;
      }
      dispatch({ type: "TRANSCRIBE_OK", transcript: result.value.transcript, jobId: result.value.jobId });
      await runStructuring(result.value.transcript, state.fixtureId);
      return;
    }

    if (state.file) {
      await start(state.file);
      return;
    }

    if (state.fixtureId) {
      await startWithFixture(state.fixtureId);
    }
  }, [state.jobId, state.file, state.fixtureId, start, startWithFixture, runStructuring]);

  /**
   * Dev/demo-only path: exercises the real malformed-output error panel
   * (`src/lib/report/__fixtures__/malformed`) through the actual
   * `/api/structure` route, with no live model required. There is no real
   * transcript for a synthetic malformed payload, so this skips
   * `/api/transcribe` and supplies a placeholder transcript directly.
   */
  const startMalformedDemo = useCallback(
    async (malformedId: string) => {
      const placeholderTranscript =
        "This is a placeholder transcript used only to demonstrate the malformed AI output error panel.";
      dispatch({ type: "START", filename: `${malformedId}.demo` });
      dispatch({ type: "TRANSCRIBE_START", fixtureId: `malformed:${malformedId}` });
      dispatch({ type: "TRANSCRIBE_OK", transcript: placeholderTranscript });
      await runStructuring(placeholderTranscript, `malformed:${malformedId}`);
    },
    [runStructuring],
  );

  const reset = useCallback(() => dispatch({ type: "RESET" }), []);

  return { state, start, startWithFixture, startMalformedDemo, retryStructuring, retryTranscription, reset };
}
