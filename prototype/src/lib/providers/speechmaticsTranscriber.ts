import { loadEnv } from "@/lib/config/env";
import { logEvent } from "@/lib/log";
import { httpRequest } from "@/lib/providers/httpClient";
import type { Result, TranscribeInput, TranscribeOutput, Transcriber } from "@/lib/providers/types";

/**
 * The live Speechmatics adapter (PLAN.md §4.7, M5). Batch transcription is
 * an async job (P4: `POST /v2/jobs` -> poll `GET /v2/jobs/{id}` -> fetch
 * `GET /v2/jobs/{id}/transcript`), so an aborted client request must
 * **resume by `jobId`, never resubmit the audio** — a resubmit would
 * double-bill a job that has probably already finished.
 *
 * **Explicitly untested against the real API** (no key exists pre-window,
 * C-2) — `speechmaticsTranscriber.test.ts` exercises this against a mocked
 * `fetch` only, asserting request shape and that `resume` never issues
 * `POST /v2/jobs`.
 */

const POLL_BACKOFF_SEQUENCE_MS = [1_000, 2_000, 4_000, 8_000];
const POLL_CEILING_MS = 110_000;
const SUBMIT_TIMEOUT_MS = 35_000;
const POLL_REQUEST_TIMEOUT_MS = 10_000;

/** SECURITY.md M-4 — upstream error text (`HTTP 401`, a timed-out URL, etc.)
 * must never reach the client; the raw detail is logged server-side only
 * (see the catch sites below) and this fixed string is all a caller sees. */
const GENERIC_TRANSCRIBE_ERROR_MESSAGE = "The transcription service is temporarily unavailable. Please try again.";

interface JobSubmitResponse {
  id: string;
}

interface JobStatusResponse {
  job: { id: string; status: "running" | "done" | "rejected" };
}

function authHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey}` };
}

async function submitJob(env: ReturnType<typeof loadEnv>, bytes: Uint8Array, filename: string, mimeType: string): Promise<string> {
  const formData = new FormData();
  // Buffer.from() (Node, server-side only) guarantees a concrete ArrayBuffer
  // backing — Uint8Array's `buffer` type widens to ArrayBufferLike, which
  // Blob's BlobPart type does not accept.
  formData.set("data_file", new Blob([Buffer.from(bytes)], { type: mimeType }), filename);
  formData.set(
    "config",
    JSON.stringify({ type: "transcription", transcription_config: { language: "en", operating_point: "enhanced" } }),
  );

  const response = await httpRequest({
    url: `${env.speechmatics.apiUrl}/jobs`,
    method: "POST",
    headers: authHeaders(env.speechmatics.apiKey ?? ""),
    body: formData,
    timeoutMs: SUBMIT_TIMEOUT_MS,
  });

  if (!response.ok) {
    throw new Error(`Speechmatics job submission failed: HTTP ${response.status}`);
  }
  const parsed = (await response.json()) as JobSubmitResponse;
  logEvent("speechmatics.job.submitted", { jobId: parsed.id });
  return parsed.id;
}

async function pollUntilDone(env: ReturnType<typeof loadEnv>, jobId: string): Promise<void> {
  const deadline = Date.now() + POLL_CEILING_MS;
  let attempt = 0;

  while (Date.now() < deadline) {
    const response = await httpRequest({
      url: `${env.speechmatics.apiUrl}/jobs/${jobId}`,
      method: "GET",
      headers: authHeaders(env.speechmatics.apiKey ?? ""),
      timeoutMs: POLL_REQUEST_TIMEOUT_MS,
    });
    if (!response.ok) throw new Error(`Speechmatics job poll failed: HTTP ${response.status}`);

    const parsed = (await response.json()) as JobStatusResponse;
    logEvent("speechmatics.job.polled", { jobId, status: parsed.job.status });

    if (parsed.job.status === "done") return;
    if (parsed.job.status === "rejected") throw new Error(`Speechmatics job ${jobId} was rejected`);

    const waitMs = POLL_BACKOFF_SEQUENCE_MS[Math.min(attempt, POLL_BACKOFF_SEQUENCE_MS.length - 1)];
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    attempt += 1;
  }

  throw new Error(`Speechmatics job ${jobId} did not complete within ${POLL_CEILING_MS / 1000}s`);
}

async function fetchTranscript(env: ReturnType<typeof loadEnv>, jobId: string): Promise<string> {
  const response = await httpRequest({
    url: `${env.speechmatics.apiUrl}/jobs/${jobId}/transcript?format=txt`,
    method: "GET",
    headers: authHeaders(env.speechmatics.apiKey ?? ""),
    timeoutMs: POLL_REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) throw new Error(`Speechmatics transcript fetch failed: HTTP ${response.status}`);
  return response.text();
}

/**
 * `DELETE /v2/jobs/{id}` — cancels an abandoned job so it isn't billed to
 * completion for nothing. Endpoint existence is confirmed at V2 (build
 * week), not assumed here; a failure is logged and swallowed rather than
 * thrown, since abandoning-in-place is the documented fallback (§4.7 step 4).
 */
export async function cancelJob(jobId: string): Promise<void> {
  const env = loadEnv();
  try {
    const response = await httpRequest({
      url: `${env.speechmatics.apiUrl}/jobs/${jobId}`,
      method: "DELETE",
      headers: authHeaders(env.speechmatics.apiKey ?? ""),
      timeoutMs: POLL_REQUEST_TIMEOUT_MS,
      retryOnServerError: false,
    });
    if (!response.ok) {
      logEvent("speechmatics.job.abandoned", { jobId, reason: `cancel returned HTTP ${response.status}` });
    }
  } catch {
    logEvent("speechmatics.job.abandoned", { jobId, reason: "cancel endpoint unreachable" });
  }
}

async function runJob(env: ReturnType<typeof loadEnv>, jobId: string): Promise<Result<TranscribeOutput>> {
  const start = Date.now();
  try {
    await pollUntilDone(env, jobId);
    const transcript = await fetchTranscript(env, jobId);
    return { ok: true, value: { transcript, jobId, provider: "speechmatics", ms: Date.now() - start } };
  } catch (err) {
    // SECURITY.md M-4 — `err.message` here may embed the upstream URL and
    // HTTP status (e.g. from `httpClient.ts`'s `HttpTimeoutError`). Log the
    // detail server-side only; the client gets a fixed generic message.
    const detail = err instanceof Error ? err.message : "Speechmatics transcription failed.";
    logEvent("pipeline.transcribe.err", { jobId, detail });
    return { ok: false, error: { code: "transcription_failed", message: GENERIC_TRANSCRIBE_ERROR_MESSAGE, rawText: undefined } };
  }
}

export const speechmaticsTranscriber: Transcriber = {
  async transcribe(input: TranscribeInput): Promise<Result<TranscribeOutput>> {
    const env = loadEnv();
    const start = Date.now();
    logEvent("pipeline.transcribe.start", { mode: "live", kind: input.kind });

    if (input.kind === "resume") {
      // Never resubmits the audio — re-polls the existing job only (§4.7 step 3).
      logEvent("pipeline.transcribe.resume", { jobId: input.jobId });
      return runJob(env, input.jobId);
    }

    if (input.kind === "fixture") {
      return {
        ok: false,
        error: { code: "invalid_request", message: "The live Speechmatics adapter does not accept fixture input; use mock mode." },
      };
    }

    try {
      const jobId = await submitJob(env, input.bytes, input.filename, input.mimeType);
      const result = await runJob(env, jobId);
      logEvent(result.ok ? "pipeline.transcribe.ok" : "pipeline.transcribe.err", { jobId, ms: Date.now() - start });
      // Submission succeeded even if the job later failed — carry the jobId
      // on the error so the caller can resume-not-resubmit (§4.7) instead of
      // re-uploading the audio.
      return result.ok ? result : { ok: false, error: { ...result.error, jobId } };
    } catch (err) {
      // SECURITY.md M-4 — `err.message` may embed the submission URL or HTTP
      // status; log it server-side only and return a fixed generic message.
      const detail = err instanceof Error ? err.message : "Speechmatics submission failed.";
      logEvent("pipeline.transcribe.err", { detail, ms: Date.now() - start });
      return { ok: false, error: { code: "transcription_failed", message: GENERIC_TRANSCRIBE_ERROR_MESSAGE } };
    }
  },
};
