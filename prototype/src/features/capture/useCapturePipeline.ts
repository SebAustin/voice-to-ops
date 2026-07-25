"use client";

import { useCallback, useReducer } from "react";
import type { Warning } from "@/lib/providers/types";
import type { StructuredReport } from "@/lib/report/schema";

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
  rawOutput?: string;
}

type Action =
  | { type: "START"; filename: string; file?: File }
  | { type: "TRANSCRIBE_START"; fixtureId: string }
  | { type: "TRANSCRIBE_OK"; transcript: string; jobId?: string }
  | { type: "TRANSCRIBE_ERR"; message: string; jobId?: string }
  | { type: "STRUCTURE_START" }
  | { type: "STRUCTURE_OK"; report: StructuredReport; warnings: Warning[] }
  | { type: "STRUCTURE_ERR"; message: string; rawOutput?: string }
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
      return { ...state, step: "error-transcribe", errorMessage: action.message, jobId: action.jobId ?? state.jobId };
    case "STRUCTURE_START":
      return { ...state, step: "structuring" };
    case "STRUCTURE_OK":
      return { ...state, step: "ready", report: action.report, warnings: action.warnings };
    case "STRUCTURE_ERR":
      return { ...state, step: "error-structure", errorMessage: action.message, rawOutput: action.rawOutput };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

/** Mock-mode convenience (M2/M3): a digit in the filename picks a fixture — see `mockTranscriber.ts`. */
function inferFixtureIdFromFilename(filename: string): string {
  const match = filename.match(/00([1-4])/);
  const byNumber: Record<string, string> = {
    "1": "hvac-001-rtu-critical",
    "2": "hvac-002-routine-pm",
    "3": "hvac-003-hypothetical-trap",
    "4": "hvac-004-messy-lowinfo",
  };
  return (match && byNumber[match[1]]) || "hvac-001-rtu-critical";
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

interface TranscribeErrorShape {
  message: string;
  rawText?: string;
  jobId?: string;
}

async function postJson<T>(url: string, body: unknown): Promise<{ ok: true; value: T } | { ok: false; error: TranscribeErrorShape }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (json.ok) return { ok: true, value: json.value as T };
  return {
    ok: false,
    error: { message: json.error?.message ?? "Request failed.", rawText: json.error?.rawText, jobId: json.error?.jobId },
  };
}

export function useCapturePipeline() {
  const [state, dispatch] = useReducer(reducer, initialState);

  const runStructuring = useCallback(async (transcript: string, fixtureId?: string) => {
    dispatch({ type: "STRUCTURE_START" });
    const result = await postJson<{ report: StructuredReport; warnings: Warning[] }>("/api/structure", {
      transcript,
      fixtureId,
    });
    if (result.ok) {
      dispatch({ type: "STRUCTURE_OK", report: result.value.report, warnings: result.value.warnings });
    } else {
      dispatch({ type: "STRUCTURE_ERR", message: result.error.message, rawOutput: result.error.rawText });
    }
  }, []);

  const start = useCallback(
    async (file: File) => {
      dispatch({ type: "START", filename: file.name, file });
      const fixtureId = inferFixtureIdFromFilename(file.name);
      dispatch({ type: "TRANSCRIBE_START", fixtureId });

      const audioBase64 = await fileToBase64(file);
      const result = await postJson<{ transcript: string; jobId?: string }>("/api/transcribe", {
        kind: "audio",
        filename: file.name,
        mimeType: file.type || "audio/wav",
        audioBase64,
      });
      if (!result.ok) {
        dispatch({ type: "TRANSCRIBE_ERR", message: result.error.message, jobId: result.error.jobId });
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

      const result = await postJson<{ transcript: string }>("/api/transcribe", { kind: "fixture", fixtureId });
      if (!result.ok) {
        dispatch({ type: "TRANSCRIBE_ERR", message: result.error.message });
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
      const result = await postJson<{ transcript: string; jobId?: string }>("/api/transcribe", {
        kind: "resume",
        jobId: state.jobId,
      });
      if (!result.ok) {
        dispatch({ type: "TRANSCRIBE_ERR", message: result.error.message, jobId: result.error.jobId ?? state.jobId });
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
