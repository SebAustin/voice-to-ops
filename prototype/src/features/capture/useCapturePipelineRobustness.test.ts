import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { isRetryableErrorCode, NON_RETRYABLE_ERROR_CODES, useCapturePipeline } from "@/features/capture/useCapturePipeline";
import { MAX_UPLOAD_BYTES } from "@/lib/uploadLimits";
import type { StructuredReport } from "@/lib/report/schema";

/**
 * reviews/2026-07-26-full-review.md RH-1/RH-2/RH-5/RM-6 — split out of
 * `useCapturePipeline.test.ts` (which covers the reducer/state-machine
 * happy paths and existing retry behavior) purely to keep both files under
 * the repo's 400-line cap; same fixtures, same `fetch`-stubbing idiom.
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

describe("useCapturePipeline — RH-1: postJson has a failure path for a rejected fetch or a non-JSON body", () => {
  it("a rejected fetch (offline/DNS/connection reset) lands on error-transcribe, never stuck or uncaught", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorMessage).toMatch(/network/i);
  });

  it("a non-JSON response body lands on error-transcribe rather than throwing out of response.json()", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      json: async () => {
        throw new SyntaxError("Unexpected token < in JSON");
      },
    } as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorMessage).toMatch(/unexpected response/i);
  });

  it("a rejected fetch during structuring lands on error-structure, never stuck on 'structuring' forever", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse({ transcript: "site note transcript" }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("error-structure");
  });
});

describe("useCapturePipeline — RH-2: error.code is carried through and drives retryability", () => {
  it("carries the server's error code into state.errorCode and its actual message into state.errorMessage", async () => {
    stubFetchSequence(
      errResponse({ message: "Transcript too long — split this dictation into separate site notes.", code: "transcript_too_long" }),
    );
    const { result } = renderHook(() => useCapturePipeline());

    await act(async () => {
      await result.current.startWithFixture("hvac-001-rtu-critical");
    });

    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorCode).toBe("transcript_too_long");
    expect(result.current.state.errorMessage).toBe("Transcript too long — split this dictation into separate site notes.");
  });

  it("isRetryableErrorCode is false for every code in NON_RETRYABLE_ERROR_CODES and for server_budget_exceeded", () => {
    for (const code of NON_RETRYABLE_ERROR_CODES) {
      expect(isRetryableErrorCode(code)).toBe(false);
    }
    expect(isRetryableErrorCode("server_budget_exceeded")).toBe(false);
  });

  it("isRetryableErrorCode is true for a transient failure code and for an unknown/absent code", () => {
    expect(isRetryableErrorCode("transcription_failed")).toBe(true);
    expect(isRetryableErrorCode(undefined)).toBe(true);
  });
});

describe("useCapturePipeline — RH-5: an oversized or unsupported file is rejected before any network call", () => {
  it("rejects a file over MAX_UPLOAD_BYTES without ever calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const oversized = new File([new Uint8Array(1)], "clip.wav", { type: "audio/wav" });
    Object.defineProperty(oversized, "size", { value: MAX_UPLOAD_BYTES + 1 });

    const { result } = renderHook(() => useCapturePipeline());
    await act(async () => {
      await result.current.start(oversized);
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorCode).toBe("invalid_request");
    expect(result.current.state.errorMessage).toMatch(/MB upload limit/);
  });

  it("rejects an unsupported file extension without ever calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const wrongType = new File(["not audio"], "notes.txt", { type: "text/plain" });

    const { result } = renderHook(() => useCapturePipeline());
    await act(async () => {
      await result.current.start(wrongType);
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.state.step).toBe("error-transcribe");
    expect(result.current.state.errorCode).toBe("invalid_request");
    expect(result.current.state.errorMessage).toMatch(/Unsupported audio type/);
  });

  it("accepts a valid file and proceeds to call fetch normally", async () => {
    stubFetchSequence(okResponse({ transcript: "t", jobId: "job-1" }), okResponse({ report: REPORT, warnings: [] }));
    const validFile = new File([new Uint8Array(10)], "clip-001.wav", { type: "audio/wav" });

    const { result } = renderHook(() => useCapturePipeline());
    await act(async () => {
      await result.current.start(validFile);
    });

    expect(result.current.state.step).toBe("ready");
  });
});

describe("useCapturePipeline — RM-6: aborts the in-flight fetch on unmount", () => {
  it("aborts the AbortController's signal when the component unmounts", async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn().mockImplementationOnce((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise(() => {}); // never resolves — simulates an in-flight request
    });
    vi.stubGlobal("fetch", fetchMock);

    const { result, unmount } = renderHook(() => useCapturePipeline());

    act(() => {
      void result.current.startWithFixture("hvac-001-rtu-critical");
    });

    await waitFor(() => expect(capturedSignal).toBeDefined());
    expect(capturedSignal?.aborted).toBe(false);

    unmount();

    expect(capturedSignal?.aborted).toBe(true);
  });
});
