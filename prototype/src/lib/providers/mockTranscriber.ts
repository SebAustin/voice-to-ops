import { getFixtureById } from "@/lib/fixtures";
import { inferFixtureIdFromFilename } from "@/lib/fixtures/inferFixtureId";
import { logEvent } from "@/lib/log";
import type { Result, TranscribeInput, TranscribeOutput, Transcriber } from "@/lib/providers/types";

/**
 * Mock Speechmatics adapter (DEPLOYMENT-CONTEXT.md §1.3). Deterministic,
 * zero network, zero key. Real audio bytes are never decoded here — see
 * `inferFixtureIdFromFilename` (`@/lib/fixtures/inferFixtureId`) for the
 * mock-mode filename convention that keeps a genuine `<input type="file">`
 * upload path working end to end without a live transcription provider.
 */

/** Re-exported for existing callers/tests — the implementation now lives in
 * `@/lib/fixtures/inferFixtureId`, shared with the client (RM-8). */
export { inferFixtureIdFromFilename };

function transcribeByFixtureId(fixtureId: string): Result<TranscribeOutput> {
  const fixture = getFixtureById(fixtureId);
  if (!fixture) {
    console.log(`[MOCK] no fixture matched for id "${fixtureId}"`);
    return { ok: false, error: { code: "no_fixture_matched", message: `Unknown fixture id "${fixtureId}".` } };
  }
  console.log(`[MOCK] Speechmatics call skipped — returning fixture transcript for "${fixtureId}"`);
  return { ok: true, value: { transcript: fixture.transcript, provider: "mock", ms: 0 } };
}

export const mockTranscriber: Transcriber = {
  // `options` (RM-11's abort signal) is a live-adapter-only concern — mock
  // mode never issues a real job, so there is nothing to cancel.
  async transcribe(input: TranscribeInput): Promise<Result<TranscribeOutput>> {
    const start = Date.now();
    logEvent("pipeline.transcribe.start", { mode: "mock", kind: input.kind });

    if (input.kind === "fixture") {
      const result = transcribeByFixtureId(input.fixtureId);
      logEvent(result.ok ? "pipeline.transcribe.ok" : "pipeline.transcribe.err", {
        mode: "mock",
        ms: Date.now() - start,
      });
      return result;
    }

    if (input.kind === "audio") {
      const fixtureId = inferFixtureIdFromFilename(input.filename);
      const result = transcribeByFixtureId(fixtureId);
      logEvent(result.ok ? "pipeline.transcribe.ok" : "pipeline.transcribe.err", {
        mode: "mock",
        ms: Date.now() - start,
      });
      return result;
    }

    // input.kind === "resume": mock mode never issues a real jobId, so there
    // is nothing to resume. Live mode's resume-don't-resubmit path is M5.
    logEvent("pipeline.transcribe.err", { mode: "mock", ms: Date.now() - start });
    return {
      ok: false,
      error: { code: "resume_unsupported_in_mock", message: "Resuming a job is not meaningful in mock mode." },
    };
  },
};
