import { getFixtureById } from "@/lib/fixtures";
import { logEvent } from "@/lib/log";
import type { Result, TranscribeInput, TranscribeOutput, Transcriber } from "@/lib/providers/types";

/**
 * Mock Speechmatics adapter (DEPLOYMENT-CONTEXT.md §1.3). Deterministic,
 * zero network, zero key. Real audio bytes are never decoded here — see
 * `inferFixtureIdFromFilename` for the mock-mode filename convention that
 * keeps a genuine `<input type="file">` upload path working end to end
 * without a live transcription provider.
 */

const DEFAULT_FIXTURE_ID = "hvac-001-rtu-critical";

/** Mock-mode convenience: a digit in the filename picks the matching fixture. */
export function inferFixtureIdFromFilename(filename: string): string {
  const match = filename.match(/00([1-4])/);
  if (!match) return DEFAULT_FIXTURE_ID;
  const suffix = match[1];
  const byNumber: Record<string, string> = {
    "1": "hvac-001-rtu-critical",
    "2": "hvac-002-routine-pm",
    "3": "hvac-003-hypothetical-trap",
    "4": "hvac-004-messy-lowinfo",
  };
  return byNumber[suffix] ?? DEFAULT_FIXTURE_ID;
}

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
