import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/lib/fixtures";
import { inferFixtureIdFromFilename, mockTranscriber } from "@/lib/providers/mockTranscriber";

describe("mockTranscriber", () => {
  it.each(FIXTURES)("$id — returns the fixture transcript deterministically", async (fixture) => {
    const first = await mockTranscriber.transcribe({ kind: "fixture", fixtureId: fixture.id });
    const second = await mockTranscriber.transcribe({ kind: "fixture", fixtureId: fixture.id });
    expect(first).toEqual(second);
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.value.transcript).toBe(fixture.transcript);
  });

  it("fails for an unknown fixture id", async () => {
    const result = await mockTranscriber.transcribe({ kind: "fixture", fixtureId: "nope" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("no_fixture_matched");
  });

  it("infers a fixture id from an uploaded filename", async () => {
    expect(inferFixtureIdFromFilename("hvac-003-demo.wav")).toBe("hvac-003-hypothetical-trap");
    expect(inferFixtureIdFromFilename("site-note.m4a")).toBe("hvac-001-rtu-critical");
  });

  it("resolves an audio upload to the matching fixture's transcript, ignoring the actual bytes", async () => {
    const result = await mockTranscriber.transcribe({
      kind: "audio",
      filename: "clip-002.wav",
      mimeType: "audio/wav",
      bytes: new Uint8Array([1, 2, 3]),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.transcript).toBe(FIXTURES.find((f) => f.id === "hvac-002-routine-pm")!.transcript);
  });

  it("does not support resuming a job in mock mode", async () => {
    const result = await mockTranscriber.transcribe({ kind: "resume", jobId: "job-1" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("resume_unsupported_in_mock");
  });
});
