import { z } from "zod";
import { loadEnv } from "@/lib/config/env";
import { logEvent } from "@/lib/log";
import { httpRequest } from "@/lib/providers/httpClient";
import type { Result, TranscribeInput, TranscribeOptions, TranscribeOutput, Transcriber } from "@/lib/providers/types";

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

/**
 * RM-10 — the upstream response body is untrusted network input, not just
 * unvalidated. A shape that doesn't match (`{}`, an HTML error page, a
 * differently-versioned API response) previously threw a raw `TypeError`
 * from a bare `as` cast deep inside `.json.id`/`.choices[0]`, which the
 * outer catch relabeled as a generic outage — same failure mode, worse
 * diagnosis. `.parse()` throws a descriptive `ZodError` instead, caught by
 * the same existing handling, logged with a useful detail server-side.
 */
const jobSubmitResponseSchema = z.object({ id: z.string().min(1) });
const jobStatusResponseSchema = z.object({
  job: z.object({ id: z.string().min(1), status: z.enum(["running", "done", "rejected"]) }),
});

type JobSubmitResponse = z.infer<typeof jobSubmitResponseSchema>;
type JobStatusResponse = z.infer<typeof jobStatusResponseSchema>;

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
    // RH-3 — submitting a job bills real money and is not idempotent;
    // retrying it on a 429/5xx would risk a second billed job for the same
    // audio, exactly what resume-not-resubmit (§4.7) exists to avoid.
    retryOnServerError: false,
  });

  if (!response.ok) {
    throw new Error(`Speechmatics job submission failed: HTTP ${response.status}`);
  }
  const parsed: JobSubmitResponse = jobSubmitResponseSchema.parse(await response.json());
  logEvent("speechmatics.job.submitted", { jobId: parsed.id });
  return parsed.id;
}

/** Exported for a direct unit test of RM-11's deadline-math fix — never lets
 * the backoff wait itself push the loop past the deadline. */
export function clampedBackoffMs(backoffMs: number, remainingMs: number): number {
  return Math.min(backoffMs, remainingMs);
}

/**
 * RM-11 — the deadline was previously only checked at the top of the loop,
 * so a single iteration (up to `POLL_REQUEST_TIMEOUT_MS` for the request,
 * plus up to the largest backoff step) could overrun `POLL_CEILING_MS` by
 * several seconds before the *next* loop check caught it. The backoff wait
 * is now clamped to the remaining budget and the loop exits as soon as the
 * deadline passes, rather than starting another full iteration.
 */
async function pollUntilDone(env: ReturnType<typeof loadEnv>, jobId: string): Promise<void> {
  const deadline = Date.now() + POLL_CEILING_MS;
  let attempt = 0;

  while (true) {
    const response = await httpRequest({
      url: `${env.speechmatics.apiUrl}/jobs/${jobId}`,
      method: "GET",
      headers: authHeaders(env.speechmatics.apiKey ?? ""),
      timeoutMs: POLL_REQUEST_TIMEOUT_MS,
    });
    if (!response.ok) throw new Error(`Speechmatics job poll failed: HTTP ${response.status}`);

    const parsed: JobStatusResponse = jobStatusResponseSchema.parse(await response.json());
    logEvent("speechmatics.job.polled", { jobId, status: parsed.job.status });

    if (parsed.job.status === "done") return;
    if (parsed.job.status === "rejected") throw new Error(`Speechmatics job ${jobId} was rejected`);

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;

    const backoffMs = POLL_BACKOFF_SEQUENCE_MS[Math.min(attempt, POLL_BACKOFF_SEQUENCE_MS.length - 1)];
    await new Promise((resolve) => setTimeout(resolve, clampedBackoffMs(backoffMs, remainingMs)));
    attempt += 1;

    if (Date.now() >= deadline) break;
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

/**
 * RM-11 — `cancelJob` existed but was never actually called anywhere in
 * production: an abandoned job (client disconnects, tab closes mid-poll)
 * ran to completion and got billed for nothing. Wired here as a
 * fire-and-forget best-effort cancel, logged either way — never blocks or
 * fails the transcription flow itself.
 */
function wireCancelOnAbort(jobId: string, signal?: AbortSignal): void {
  if (!signal) return;
  if (signal.aborted) {
    logEvent("speechmatics.job.abandoned", { jobId, reason: "client request already aborted" });
    void cancelJob(jobId);
    return;
  }
  signal.addEventListener(
    "abort",
    () => {
      logEvent("speechmatics.job.abandoned", { jobId, reason: "client request aborted — cancelling" });
      void cancelJob(jobId);
    },
    { once: true },
  );
}

async function runJob(env: ReturnType<typeof loadEnv>, jobId: string, signal?: AbortSignal): Promise<Result<TranscribeOutput>> {
  wireCancelOnAbort(jobId, signal);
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
  async transcribe(input: TranscribeInput, options?: TranscribeOptions): Promise<Result<TranscribeOutput>> {
    const env = loadEnv();
    const start = Date.now();
    logEvent("pipeline.transcribe.start", { mode: "live", kind: input.kind });

    if (input.kind === "resume") {
      // Never resubmits the audio — re-polls the existing job only (§4.7 step 3).
      logEvent("pipeline.transcribe.resume", { jobId: input.jobId });
      return runJob(env, input.jobId, options?.signal);
    }

    if (input.kind === "fixture") {
      return {
        ok: false,
        error: { code: "invalid_request", message: "The live Speechmatics adapter does not accept fixture input; use mock mode." },
      };
    }

    try {
      const jobId = await submitJob(env, input.bytes, input.filename, input.mimeType);
      const result = await runJob(env, jobId, options?.signal);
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
