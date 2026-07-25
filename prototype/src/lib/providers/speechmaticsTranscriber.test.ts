import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response;
}

/**
 * Request-shape tests against a mocked global `fetch` — PLAN.md M5's
 * acceptance criterion, including the resume-don't-resubmit rule (§4.7).
 * **No real network call is ever made.**
 */
describe("speechmaticsTranscriber", () => {
  beforeEach(() => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.stubEnv("SPEECHMATICS_API_KEY", "test-speechmatics-key-value");
    vi.stubEnv("SPEECHMATICS_API_URL", "https://asr.api.speechmatics.com/v2");
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("submits a job via POST /jobs, then polls and fetches once the job is done", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: "job-123" })) // submit
      .mockResolvedValueOnce(jsonResponse({ job: { id: "job-123", status: "done" } })) // poll
      .mockResolvedValueOnce(jsonResponse("the transcribed text")); // transcript fetch
    vi.stubGlobal("fetch", fetchMock);

    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    const result = await speechmaticsTranscriber.transcribe({
      kind: "audio",
      bytes: new Uint8Array([1, 2, 3]),
      mimeType: "audio/wav",
      filename: "clip.wav",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.transcript).toBe("the transcribed text");
      expect(result.value.jobId).toBe("job-123");
      expect(result.value.provider).toBe("speechmatics");
    }

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [submitUrl, submitInit] = fetchMock.mock.calls[0];
    expect(submitUrl).toBe("https://asr.api.speechmatics.com/v2/jobs");
    expect(submitInit.method).toBe("POST");
    expect(submitInit.headers.Authorization).toBe("Bearer test-speechmatics-key-value");
    expect(submitInit.body).toBeInstanceOf(FormData);

    const [pollUrl] = fetchMock.mock.calls[1];
    expect(pollUrl).toBe("https://asr.api.speechmatics.com/v2/jobs/job-123");

    const [transcriptUrl] = fetchMock.mock.calls[2];
    expect(transcriptUrl).toBe("https://asr.api.speechmatics.com/v2/jobs/job-123/transcript?format=txt");
  });

  it("resume issues GET /jobs/{id} and NEVER POST /jobs (§4.7 — never resubmit a running job)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ job: { id: "job-456", status: "done" } })) // poll
      .mockResolvedValueOnce(jsonResponse("resumed transcript")); // fetch
    vi.stubGlobal("fetch", fetchMock);

    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    const result = await speechmaticsTranscriber.transcribe({ kind: "resume", jobId: "job-456" });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.transcript).toBe("resumed transcript");

    for (const call of fetchMock.mock.calls) {
      const [url, init] = call;
      const method = init?.method ?? "GET";
      expect(method).not.toBe("POST");
      expect(url).not.toBe("https://asr.api.speechmatics.com/v2/jobs");
    }
    expect(fetchMock.mock.calls[0][0]).toBe("https://asr.api.speechmatics.com/v2/jobs/job-456");
  });

  it("polls with capped exponential backoff (1s, 2s, 4s, 8s, 8s, ...) until done", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ job: { id: "job-789", status: "running" } }))
      .mockResolvedValueOnce(jsonResponse({ job: { id: "job-789", status: "running" } }))
      .mockResolvedValueOnce(jsonResponse({ job: { id: "job-789", status: "done" } }))
      .mockResolvedValueOnce(jsonResponse("eventually transcribed"));
    vi.stubGlobal("fetch", fetchMock);

    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    const pending = speechmaticsTranscriber.transcribe({ kind: "resume", jobId: "job-789" });

    await vi.advanceTimersByTimeAsync(1_000); // first backoff step
    await vi.advanceTimersByTimeAsync(2_000); // second backoff step
    const result = await pending;

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4); // 3 polls + 1 transcript fetch
    vi.useRealTimers();
  });

  it("SECURITY.md M-4 — a submission failure never relays the upstream URL or HTTP status to the client", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, false, 401));
    vi.stubGlobal("fetch", fetchMock);

    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    const result = await speechmaticsTranscriber.transcribe({
      kind: "audio",
      bytes: new Uint8Array([1, 2, 3]),
      mimeType: "audio/wav",
      filename: "clip.wav",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).not.toContain("401");
      expect(result.error.message).not.toContain("HTTP");
      expect(result.error.message).not.toContain("asr.api.speechmatics.com");
    }
  });

  it("rejects fixture input — the live adapter has no fixture concept", async () => {
    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    const result = await speechmaticsTranscriber.transcribe({ kind: "fixture", fixtureId: "hvac-001-rtu-critical" });
    expect(result.ok).toBe(false);
  });
});

describe("cancelJob — abandons in place if the cancel endpoint fails, never throws", () => {
  beforeEach(() => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.stubEnv("SPEECHMATICS_API_KEY", "test-speechmatics-key-value");
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("issues DELETE /jobs/{id}", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, true, 200));
    vi.stubGlobal("fetch", fetchMock);

    const { cancelJob } = await import("@/lib/providers/speechmaticsTranscriber");
    await cancelJob("job-to-cancel");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("job-to-cancel");
    expect(init.method).toBe("DELETE");
  });

  it("does not throw when the cancel endpoint is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );
    const { cancelJob } = await import("@/lib/providers/speechmaticsTranscriber");
    await expect(cancelJob("job-x")).resolves.toBeUndefined();
  });
});
