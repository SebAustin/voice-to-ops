import { logEvent } from "@/lib/log";

/**
 * The transport layer for both live adapters (PLAN.md M5). Owns three
 * things and nothing else:
 *
 * 1. **I-7 — the single per-session model-call counter.** `guardrails.ts`
 *    does NOT own this (PLAN.md §4.4/§10) — duplicating it there would give
 *    two counters that disagree. Only Featherless chat-completion calls
 *    count against it; it protects the $25 Featherless credit from a
 *    render loop, not the Speechmatics budget.
 * 2. **Per-call timeout + one retry on 5xx/429**, honouring `Retry-After`.
 * 3. **Redacted logging** — `Authorization` never reaches a log line.
 */

const DEFAULT_TIMEOUT_MS = 35_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const DEFAULT_RETRY_DELAY_MS = 1_000;

export class SessionCallBudgetExceededError extends Error {}
export class HttpTimeoutError extends Error {}

let modelCallCount = 0;

/** Test-only: resets the module-level I-7 counter between test files. */
export function resetModelCallCount(): void {
  modelCallCount = 0;
}

export function getModelCallCount(): number {
  return modelCallCount;
}

/**
 * I-7. Call once immediately before every Featherless chat-completion
 * request (not before Speechmatics calls). Throws before the request is
 * ever sent once `maxPerSession` is reached.
 */
export function reserveModelCall(maxPerSession: number): void {
  if (modelCallCount >= maxPerSession) {
    throw new SessionCallBudgetExceededError(
      `MAX_LLM_CALLS_PER_SESSION (${maxPerSession}) exceeded — refusing to place another Featherless call this session.`,
    );
  }
  modelCallCount += 1;
  logEvent("budget.remaining", { remaining: maxPerSession - modelCallCount, cap: maxPerSession });
}

/** Exported so callers can log request shape without ever putting a key in a log line. */
export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const redacted: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    redacted[key] = key.toLowerCase() === "authorization" ? "[redacted]" : value;
  }
  return redacted;
}

export interface HttpRequestOptions {
  url: string;
  method: "GET" | "POST" | "DELETE";
  headers?: Record<string, string>;
  body?: BodyInit;
  timeoutMs?: number;
  /** One retry on 429/5xx, honouring `Retry-After` — default true, opt out for non-idempotent submit calls if ever needed. */
  retryOnServerError?: boolean;
}

function parseRetryAfterMs(response: Response): number {
  const header = response.headers.get("retry-after");
  if (!header) return DEFAULT_RETRY_DELAY_MS;
  const seconds = Number.parseInt(header, 10);
  return Number.isFinite(seconds) ? seconds * 1000 : DEFAULT_RETRY_DELAY_MS;
}

async function fetchOnce(options: HttpRequestOptions): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(options.url, {
      method: options.method,
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new HttpTimeoutError(`Request to ${options.url} timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Fetch with a per-call abort timeout and one retry on 429/5xx honouring `Retry-After`. */
export async function httpRequest(options: HttpRequestOptions): Promise<Response> {
  const retryOnServerError = options.retryOnServerError ?? true;
  const response = await fetchOnce(options);

  if (retryOnServerError && RETRYABLE_STATUS.has(response.status)) {
    await delay(parseRetryAfterMs(response));
    return fetchOnce(options);
  }

  return response;
}
