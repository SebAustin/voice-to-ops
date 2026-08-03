import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetModelCallCount } from "@/lib/providers/httpClient";

const VALID_REPORT = {
  reportVersion: "1.0",
  summary: "A technician inspected the rooftop unit and found it operating within normal parameters overall.",
  findings: [],
  actionItems: [],
  materials: [],
  unclear: [],
};

function chatCompletion(content: string, finishReason: "stop" | "length" = "stop") {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content }, finish_reason: finishReason }] }),
  } as Response;
}

/**
 * Request-shape tests against a mocked global `fetch` — PLAN.md M5's
 * acceptance criterion. **No real network call is ever made.**
 */
describe("featherlessStructurer", () => {
  beforeEach(() => {
    resetModelCallCount();
    vi.stubEnv("FEATHERLESS_MODE", "live");
    vi.stubEnv("FEATHERLESS_API_KEY", "test-featherless-key-value");
    vi.stubEnv("FEATHERLESS_API_URL", "https://api.featherless.ai/v1");
    vi.stubEnv("FEATHERLESS_MODEL", "meta-llama/Llama-3.3-70B-Instruct");
    vi.stubEnv("MAX_LLM_CALLS_PER_SESSION", "25");
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("issues exactly one call with the documented request shape on a valid first attempt", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chatCompletion(JSON.stringify(VALID_REPORT)));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.calls).toBe(1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.featherless.ai/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-featherless-key-value");
    expect(init.headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(init.body);
    expect(body.model).toBe("meta-llama/Llama-3.3-70B-Instruct");
    expect(body.temperature).toBe(0);
    expect(body.seed).toBe(7);
    expect(body.max_tokens).toBe(1200);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].content).toContain("<<<TRANSCRIPT");
  });

  it("retries once at max_tokens 1800 on an O-11 truncation, and succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(chatCompletion("{\"reportVersion\":\"1.0\", truncated", "length"))
      .mockResolvedValueOnce(chatCompletion(JSON.stringify(VALID_REPORT)));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.calls).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody.max_tokens).toBe(1800);
  });

  it("issues at most 2 model calls per structuring request — a third is never sent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chatCompletion("not valid json at all"));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("adds chat_template_kwargs.enable_thinking=false only for Qwen3 models", async () => {
    vi.stubEnv("FEATHERLESS_MODEL", "Qwen/Qwen3-32B");
    const fetchMock = vi.fn().mockResolvedValue(chatCompletion(JSON.stringify(VALID_REPORT)));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("never lets Authorization reach anywhere outside the request headers object", async () => {
    const fetchMock = vi.fn().mockResolvedValue(chatCompletion(JSON.stringify(VALID_REPORT)));
    vi.stubGlobal("fetch", fetchMock);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    const loggedLines = logSpy.mock.calls.map((args) => JSON.stringify(args));
    expect(loggedLines.some((line) => line.includes("test-featherless-key-value"))).toBe(false);
    logSpy.mockRestore();
  });

  it("SECURITY.md M-3/M-4 — a non-2xx upstream response becomes a Result, never a throw, with no HTTP detail in the message", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => ({}) } as Response);
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("structuring_failed");
      expect(result.error.message).not.toContain("502");
      expect(result.error.message).not.toContain("HTTP");
      expect(result.error.message).not.toContain("featherless.ai");
    }
  });

  it("RH-3 — a 429/5xx on a chat-completion call is not retried by httpClient (non-idempotent; a retry could double-bill)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) } as Response);
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    // A single fetch call: httpClient's automatic 429/5xx retry never
    // fires, and the throw from callFeatherless happens before
    // attemptStructuring's own (separate) up-to-2-calls retry logic is ever
    // reached (that logic only fires on a schema-validation failure).
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("RM-10 — a malformed chat-completion response (missing choices) is a Result failure, not an uncaught TypeError", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ notChoices: true }) } as Response);
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("structuring_failed");
      expect(result.error.message).toBe("The structuring service is temporarily unavailable. Please try again.");
    }
  });

  it("RM-10/RL-2 — an empty choices array is a Result failure, never a TypeError reading choices[0]", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ choices: [] }) } as Response);
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("structuring_failed");
  });

  it("RM-7 — the 80s budget timer is cleared once structuring resolves via the fast path, not left running", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(chatCompletion(JSON.stringify(VALID_REPORT)));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const pending = featherlessStructurer.structure({ transcript: "a".repeat(80) });
    await vi.advanceTimersByTimeAsync(0);
    const result = await pending;

    expect(result.ok).toBe(true);
    // No lingering timer (the 80s budget timeout) once structuring has
    // resolved via the fast path — previously it stayed pending until it
    // fired 80s later regardless, keeping the event loop alive for nothing.
    expect(vi.getTimerCount()).toBe(0);

    vi.useRealTimers();
  });

  it("respects the I-7 session cap — refuses a call once the session budget is exhausted", async () => {
    vi.stubEnv("MAX_LLM_CALLS_PER_SESSION", "1");
    vi.resetModules();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(chatCompletion("not valid json", "stop"));
    vi.stubGlobal("fetch", fetchMock);

    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    const result = await featherlessStructurer.structure({ transcript: "a".repeat(80) });

    // First attempt consumes the entire session budget (cap=1); the retry
    // this malformed response would otherwise trigger must be refused.
    expect(result.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
