import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useCapturePipeline } from "@/features/capture/useCapturePipeline";
import type { StructuredReport } from "@/lib/report/schema";

/**
 * PLAN.md §4.4/§4.7/§9 — the reducer/state machine driving the four-step
 * pipeline (idle -> transcribing -> structuring -> ready or one of two
 * distinct error states), plus the resume-don't-resubmit retry path and
 * file/jobId tracking that make retries possible without re-prompting the
 * user. `fetch` is stubbed per test so no network call ever leaves the
 * process, matching the repo's existing idiom (see httpClient.test.ts,
 * featherlessStructurer.test.ts).
 *
 * RH-1/RH-2/RH-5/RM-6 robustness coverage (reviews/2026-07-26-full-review.md)
 * lives in the sibling `useCapturePipelineRobustness.test.ts`, split out
 * purely to keep both files under the repo's 400-line cap.
 */

const REPORT: StructuredReport = {
  reportVersion: "1.0",
  summary: "s".repeat(20),
  findings: [],
  actionItems: [],
  materials: [],
  unclear: [],
};

function okResponse(value: unknown): Response {
  return { json: async () => ({ ok: true, value }) } as unknown as Response;
}

function errResponse(error: { message: string; rawText?: string; jobId?: string; code?: string }): Response {
  return { json: async () => ({ ok: false, error }) } as unknown as Response;
}

function stubFetchSequence(...responses: Response[]): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useCapturePipeline — initial state", () => {
  it("starts idle with no transcript, report, or warnings", () => {
    const { result } = renderHook(() => useCapturePipeline());
    expect(result.current.state.step).toBe("idle");
    expect(result.current.state.transcript).toBeUndefined();
    expect(result.current.state.report).toBeUndefined();
    expect(result.current.state.warnings).toEqual([]);
  });
});

describe("useCapturePipeline — startWithFixture happy path", () => {
  it("walks idle -> transcribing -> structuring -> ready", async () => {
    stubFetchSequence(
      okResponse({ transcript: "site note transcript" }),
      okResponse({ report: REPORT, warnings: [] }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("ready");
    expect(result.current.state.transcript).toBe("site note transcript");
    expect(result.current.state.report).toEqual(REPORT);
    expect(result.current.state.fixtureId).toBe("hvac-001-rtu-critical");
  });

  it("passes through a transient transcribing step before structuring", async () => {
    let resolveTranscribe: (value: Response) => void = () => {};
    const fetchMock = vi.fn().mockImplementationOnce(
      () => new Promise<Response>((resolve) => { resolveTranscribe = resolve; }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.startWithFixture("hvac-002-routine-pm");
    });

    await waitFor(() => expect(result.current.state.step).toBe("transcribing"));

    fetchMock.mockResolvedValueOnce(okResponse({ report: REPORT, warnings: [] }));
    await act(async () => {
      resolveTranscribe(okResponse({ transcript: "t" }));
      await pending;
    });

    expect(result.current.state.step).toBe("ready");
  });
});

describe("useCapturePipeline — distinct error states", () => {
  it("a transcription failure lands on error-transcribe, never error-structure", async () => {
    stubFetchSequence(errResponse({ message: "Transcription failed." }));
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorMessage).toBe("Transcription failed.");
    expect(result.current.state.report).toBeUndefined();
  });

  it("a structuring failure lands on error-structure, keeps the transcript, carries rawOutput", async () => {
    stubFetchSequence(
      okResponse({ transcript: "site note transcript" }),
      errResponse({ message: "Invalid JSON from model.", rawText: "not-json{{{" }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-003-hypothetical-trap");
    });

    expect(result.current.state.step).toBe("error-structure");
    expect(result.current.state.errorMessage).toBe("Invalid JSON from model.");
    expect(result.current.state.rawOutput).toBe("not-json{{{");
    // The transcript survives a structuring failure — it was never lost.
    expect(result.current.state.transcript).toBe("site note transcript");
  });

  it("error-transcribe and error-structure are mutually exclusive step values on the same run", async () => {
    stubFetchSequence(errResponse({ message: "boom" }));
    const { result } = renderHook(() => useCapturePipeline());
    await act(async () => {
      await result.current.startWithFixture("hvac-004-messy-lowinfo");
    });
    expect(result.current.state.step).not.toBe("error-structure");
    expect(result.current.state.step).toBe("error-transcribe");
  });
});

describe("useCapturePipeline — retryStructuring", () => {
  it("resends the retained transcript and fixtureId, never re-hits /api/transcribe", async () => {
    stubFetchSequence(
      okResponse({ transcript: "site note transcript" }),
      errResponse({ message: "Invalid JSON from model.", rawText: "bad" }),
    );
    const { result } = renderHook(() => useCapturePipeline());
    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });
    expect(result.current.state.step).toBe("error-structure");

    const fetchMock = vi.fn().mockResolvedValueOnce(okResponse({ report: REPORT, warnings: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      await result.current.retryStructuring();
    });

    expect(result.current.state.step).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/structure");
    expect(JSON.parse(init.body)).toEqual({ transcript: "site note transcript", fixtureId: "hvac-001-rtu-critical" });
  });

  it("is a no-op when there is no transcript yet", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.retryStructuring();
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.state.step).toBe("idle");
  });
});

describe("useCapturePipeline — retryTranscription: resume-don't-resubmit (PLAN.md §4.7)", () => {
  it("once a jobId is set, retry issues a resume request instead of resubmitting audio", async () => {
    const file = new File(["audio-bytes"], "clip-001.wav", { type: "audio/wav" });
    stubFetchSequence(
      errResponse({ message: "Transcription timed out.", jobId: "job-abc" }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.start(file);
    });
    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.jobId).toBe("job-abc");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      okResponse({ transcript: "resumed transcript", jobId: "job-abc" }),
    );
    fetchMock.mockResolvedValueOnce(okResponse({ report: REPORT, warnings: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      await result.current.retryTranscription();
    });

    expect(result.current.state.step).toBe("ready");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/transcribe");
    expect(JSON.parse(init.body)).toEqual({ kind: "resume", jobId: "job-abc" });
  });

  it("without a jobId, retry re-sends the retained File rather than resuming", async () => {
    const file = new File(["audio-bytes"], "clip-001.wav", { type: "audio/wav" });
    stubFetchSequence(errResponse({ message: "Transcription failed." }));
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.start(file);
    });
    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.jobId).toBeUndefined();
    expect(result.current.state.filename).toBe("clip-001.wav");

    const fetchMock = vi.fn();
    fetchMock.mockResolvedValueOnce(okResponse({ transcript: "resent transcript" }));
    fetchMock.mockResolvedValueOnce(okResponse({ report: REPORT, warnings: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      await result.current.retryTranscription();
    });

    expect(result.current.state.step).toBe("ready");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/transcribe");
    expect(JSON.parse(init.body).kind).toBe("audio");
    expect(JSON.parse(init.body).filename).toBe("clip-001.wav");
  });

  it("without a jobId or file, retry falls back to re-running the retained fixtureId", async () => {
    stubFetchSequence(errResponse({ message: "Transcription failed." }));
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-002-routine-pm");
    });
    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.jobId).toBeUndefined();
    expect(result.current.state.file).toBeUndefined();

    const fetchMock = vi.fn();
    fetchMock.mockResolvedValueOnce(okResponse({ transcript: "fixture transcript" }));
    fetchMock.mockResolvedValueOnce(okResponse({ report: REPORT, warnings: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      await result.current.retryTranscription();
    });

    expect(result.current.state.step).toBe("ready");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/transcribe");
    expect(JSON.parse(init.body)).toEqual({ kind: "fixture", fixtureId: "hvac-002-routine-pm" });
  });
});

describe("useCapturePipeline — file and jobId tracking", () => {
  it("start() retains the File object and filename in state for later retry", async () => {
    const file = new File(["audio-bytes"], "clip-003.wav", { type: "audio/wav" });
    stubFetchSequence(
      okResponse({ transcript: "t", jobId: "job-xyz" }),
      okResponse({ report: REPORT, warnings: [] }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.start(file);
    });

    expect(result.current.state.filename).toBe("clip-003.wav");
    expect(result.current.state.file).toBe(file);
    expect(result.current.state.jobId).toBe("job-xyz");
  });

  it("startWithFixture() never sets a jobId (mock mode has no Speechmatics job)", async () => {
    stubFetchSequence(
      okResponse({ transcript: "t" }),
      okResponse({ report: REPORT, warnings: [] }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.jobId).toBeUndefined();
  });
});

describe("useCapturePipeline — reset", () => {
  it("returns to the initial idle state, clearing transcript/report/errors", async () => {
    stubFetchSequence(okResponse({ transcript: "t" }), errResponse({ message: "boom" }));
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });
    expect(result.current.state.step).toBe("error-structure");

    act(() => {
      result.current.reset();
    });

    expect(result.current.state.step).toBe("idle");
    expect(result.current.state.transcript).toBeUndefined();
    expect(result.current.state.errorMessage).toBeUndefined();
    expect(result.current.state.warnings).toEqual([]);
  });
});

describe("useCapturePipeline — startMalformedDemo", () => {
  it("skips /api/transcribe and exercises /api/structure directly with a placeholder transcript", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      errResponse({ message: "Invalid JSON from model.", rawText: "{{malformed" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startMalformedDemo("missing-key");
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/structure");
    expect(result.current.state.step).toBe("error-structure");
    expect(result.current.state.rawOutput).toBe("{{malformed");
  });
});
