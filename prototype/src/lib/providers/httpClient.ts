import { logEvent } from "@/lib/log";

/**
 * The transport layer for both live adapters (PLAN.md M5). Owns three
 * things and nothing else:
 *
 * 1. **I-7 — the single model-call counter.** `guardrails.ts` does NOT own
 *    this (PLAN.md §4.4/§10) — duplicating it there would give two counters
 *    that disagree. Only Featherless chat-completion calls count against
 *    it; it protects the $25 Featherless credit from a render loop, not the
 *    Speechmatics budget.
 *
 *    RH-4 (reviews/2026-07-26-full-review.md) — named and documented
 *    honestly: this is a **per-process** counter (`processModelCallCount`
 *    below), not a per-browser-session or per-user one. It is shared across
 *    every concurrent request this Node process handles — every tab, every
 *    visitor — and, by design, never resets itself; once exhausted, every
 *    subsequent request refuses until the process restarts or
 *    `resetModelCallCount()` is called (wired to a dev-only route, see
 *    `src/app/api/dev/reset-budget/route.ts`). That is the correct
 *    trade-off for protecting a single shared demo credit, but it is not
 *    what "session" usually implies, so the code says what it actually is.
 * 2. **Per-call timeout + one retry on 5xx/429**, honouring `Retry-After`,
 *    clamped to `MAX_RETRY_DELAY_MS` (RH-3) — well under any per-call
 *    timeout, so a hostile or misconfigured `Retry-After: 3600` response
 *    can never make a route handler sleep for an hour.
 * 3. **Redacted logging** — `Authorization` never reaches a log line.
 */

const DEFAULT_TIMEOUT_MS = 35_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const DEFAULT_RETRY_DELAY_MS = 1_000;
/** RH-3 — well under `DEFAULT_TIMEOUT_MS`/any per-call `timeoutMs` used by
 * either adapter (35s), so a large `Retry-After` can never turn one retry
 * into a multi-minute (or multi-hour) hang. */
const MAX_RETRY_DELAY_MS = 10_000;

export class SessionCallBudgetExceededError extends Error {}
export class HttpTimeoutError extends Error {}

/** RH-4 — per-process, not per-session; see the module docstring above. */
let processModelCallCount = 0;

/** Test-only: resets the module-level I-7 counter between test files (and
 * the dev-only reset route, RH-4). */
export function resetModelCallCount(): void {
  processModelCallCount = 0;
}

export function getModelCallCount(): number {
  return processModelCallCount;
}

/**
 * I-7. Call once immediately before every Featherless chat-completion
 * request (not before Speechmatics calls). Throws before the request is
 * ever sent once `maxPerSession` is reached — the cap's semantics are
 * unchanged (RH-4 explicitly does not raise this limit); only the naming
 * and observability around it were dishonest before this fix.
 */
export function reserveModelCall(maxPerSession: number): void {
  if (processModelCallCount >= maxPerSession) {
    logEvent("budget.exhausted", { cap: maxPerSession });
    throw new SessionCallBudgetExceededError(
      `MAX_LLM_CALLS_PER_SESSION (${maxPerSession}) exceeded — refusing to place another Featherless call this process.`,
    );
  }
  processModelCallCount += 1;
  logEvent("budget.remaining", { remaining: maxPerSession - processModelCallCount, cap: maxPerSession });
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
  /** One retry on 429/5xx, honouring `Retry-After` (clamped — RH-3) —
   * default true; both adapters' submit/completion calls opt out
   * (non-idempotent, billed calls where a retry risks double-billing). */
  retryOnServerError?: boolean;
}

/**
 * RH-3 — `Retry-After` is server-supplied, untrusted input. A hostile or
 * misconfigured upstream returning `Retry-After: 3600` would previously
 * make a route handler `await` a full hour before retrying, tying up a
 * server resource far past any request's own timeout. Clamped to
 * `MAX_RETRY_DELAY_MS`, well under every per-call `timeoutMs` in use.
 */
function parseRetryAfterMs(response: Response): number {
  const header = response.headers.get("retry-after");
  if (!header) return DEFAULT_RETRY_DELAY_MS;
  const seconds = Number.parseInt(header, 10);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : DEFAULT_RETRY_DELAY_MS;
  return Math.min(Math.max(ms, 0), MAX_RETRY_DELAY_MS);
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
