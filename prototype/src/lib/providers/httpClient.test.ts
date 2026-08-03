import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getModelCallCount,
  httpRequest,
  redactHeaders,
  reserveModelCall,
  resetModelCallCount,
  SessionCallBudgetExceededError,
} from "@/lib/providers/httpClient";

describe("I-7 — the single per-session model-call counter", () => {
  beforeEach(() => resetModelCallCount());

  it("increments on every reservation and reports the current count", () => {
    expect(getModelCallCount()).toBe(0);
    reserveModelCall(25);
    reserveModelCall(25);
    expect(getModelCallCount()).toBe(2);
  });

  it("blocks at the configured cap (25) rather than allowing a 26th call", () => {
    for (let i = 0; i < 25; i += 1) reserveModelCall(25);
    expect(() => reserveModelCall(25)).toThrow(SessionCallBudgetExceededError);
    expect(getModelCallCount()).toBe(25);
  });

  it("blocks immediately at a lower configured cap", () => {
    reserveModelCall(1);
    expect(() => reserveModelCall(1)).toThrow(SessionCallBudgetExceededError);
  });

  it("RH-4 — logs a distinct budget.exhausted event when a reservation is refused", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    reserveModelCall(1);
    logSpy.mockClear();

    expect(() => reserveModelCall(1)).toThrow(SessionCallBudgetExceededError);

    const loggedEvents = logSpy.mock.calls.map((args) => JSON.parse(args[0] as string).event);
    expect(loggedEvents).toContain("budget.exhausted");
    logSpy.mockRestore();
  });
});

describe("redactHeaders", () => {
  it("redacts Authorization case-insensitively, leaves other headers untouched", () => {
    const redacted = redactHeaders({ Authorization: "Bearer secret-value", "Content-Type": "application/json" });
    expect(redacted.Authorization).toBe("[redacted]");
    expect(redacted["Content-Type"]).toBe("application/json");
  });
});

function jsonResponse(status: number, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (key: string) => headers[key.toLowerCase()] ?? null },
    json: async () => ({}),
  } as unknown as Response;
}

describe("httpRequest — timeout and retry mechanics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns the response directly on a 2xx with no retry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200));
    vi.stubGlobal("fetch", fetchMock);

    const response = await httpRequest({ url: "https://example.test/ok", method: "GET" });

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on a 429, honouring Retry-After, then returns the second response", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(429, { "retry-after": "1" }))
      .mockResolvedValueOnce(jsonResponse(200));
    vi.stubGlobal("fetch", fetchMock);

    const pending = httpRequest({ url: "https://example.test/retry", method: "GET" });
    await vi.advanceTimersByTimeAsync(1_000);
    const response = await pending;

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries once on a 500 with no Retry-After header (falls back to a default delay)", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(500)).mockResolvedValueOnce(jsonResponse(200));
    vi.stubGlobal("fetch", fetchMock);

    const pending = httpRequest({ url: "https://example.test/retry-500", method: "GET" });
    await vi.advanceTimersByTimeAsync(1_000);
    const response = await pending;

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 4xx that is not 429", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(400));
    vi.stubGlobal("fetch", fetchMock);

    const response = await httpRequest({ url: "https://example.test/bad-request", method: "GET" });

    expect(response.status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("respects retryOnServerError: false", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(503));
    vi.stubGlobal("fetch", fetchMock);

    const response = await httpRequest({ url: "https://example.test/no-retry", method: "GET", retryOnServerError: false });

    expect(response.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("RH-3 — clamps an oversized Retry-After (3600s) to MAX_RETRY_DELAY_MS instead of sleeping an hour", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(429, { "retry-after": "3600" }))
      .mockResolvedValueOnce(jsonResponse(200));
    vi.stubGlobal("fetch", fetchMock);

    const pending = httpRequest({ url: "https://example.test/huge-retry-after", method: "GET" });

    // A clamped wait (<= 10s) resolves; an unclamped one would still be
    // pending after only 10s of a real 3600s (1hr) wait.
    await vi.advanceTimersByTimeAsync(10_000);
    const response = await pending;

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
