import { z } from "zod";
import { loadEnv } from "@/lib/config/env";
import { logEvent } from "@/lib/log";
import { applyPostValidationChecks } from "@/lib/report/guardrailsPostCheck";
import { runOutputChecks } from "@/lib/report/guardrailsOutput";
import {
  buildRetryMessage,
  buildStructurerUserMessage,
  STRUCTURER_RETRY_MAX_TOKENS,
  STRUCTURER_SAMPLING_PARAMS,
  STRUCTURER_SYSTEM_PROMPT,
} from "@/lib/report/prompts";
import { httpRequest, reserveModelCall, SessionCallBudgetExceededError } from "@/lib/providers/httpClient";
import type { Result, StructureInput, StructureOutput, Structurer } from "@/lib/providers/types";

/**
 * The live Featherless adapter (PLAN.md M5). `temperature 0`, `seed 7`,
 * `max_tokens 1200`, O-11 retry raises `max_tokens` to 1800. Hard-capped at
 * 2 model calls per request (PLAN.md §4.4) — the counter lives in this
 * file, separate from `httpClient.ts`'s per-session I-7 counter, which
 * `reserveModelCall` still enforces on every attempt.
 *
 * **Explicitly untested against the real API** (no key exists pre-window,
 * C-2) — `featherlessStructurer.test.ts` exercises this against a mocked
 * `fetch` only, asserting request shape and the call-count ceiling.
 */

const SERVER_REQUEST_BUDGET_MS = 80_000;
const MODEL_CALL_TIMEOUT_MS = 35_000;
const MAX_CALLS_PER_REQUEST = 2;

/** SECURITY.md M-4 — never relay an upstream URL/status/timeout detail to
 * the client; the real message is logged server-side only (see the catch
 * sites below), and this fixed string is all a caller ever sees. */
const GENERIC_STRUCTURING_ERROR_MESSAGE = "The structuring service is temporarily unavailable. Please try again.";

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * RM-10/RL-2 — the upstream response body is untrusted network input. A
 * shape that doesn't match (`{}`, an HTML error page, a differently-shaped
 * API response) previously threw a raw `TypeError` from reading
 * `choices[0].message.content` off a bare `as`-cast object — most acutely,
 * `choices[0]` itself could be `undefined` (RL-2). `.parse()` throws a
 * descriptive `ZodError` instead, caught by the same existing handling
 * (`performStructuring`'s try/catch), logged with a useful detail
 * server-side, and `.min(1)` on `choices` makes `choices[0]` always defined.
 */
const chatCompletionResponseSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }), finish_reason: z.string() }))
    .min(1),
});

type ChatCompletionResponse = z.infer<typeof chatCompletionResponseSchema>;

function isQwen3(model: string): boolean {
  return /qwen3/i.test(model);
}

async function callFeatherless(
  env: ReturnType<typeof loadEnv>,
  messages: ChatMessage[],
  maxTokens: number,
): Promise<{ rawText: string; finishReason: "stop" | "length" }> {
  const body: Record<string, unknown> = {
    model: env.featherless.model,
    messages,
    temperature: STRUCTURER_SAMPLING_PARAMS.temperature,
    top_p: STRUCTURER_SAMPLING_PARAMS.top_p,
    seed: STRUCTURER_SAMPLING_PARAMS.seed,
    max_tokens: maxTokens,
  };
  if (isQwen3(env.featherless.model)) {
    body.chat_template_kwargs = { enable_thinking: false };
  }

  const response = await httpRequest({
    url: `${env.featherless.apiUrl}/chat/completions`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.featherless.apiKey}`,
    },
    body: JSON.stringify(body),
    timeoutMs: MODEL_CALL_TIMEOUT_MS,
    // RH-3 — a chat-completion call is billed and not idempotent; retrying
    // it on a 429/5xx risks a second billed call for the same prompt,
    // eating into the 2-calls-per-request budget for nothing.
    retryOnServerError: false,
  });

  if (!response.ok) {
    throw new Error(`Featherless request failed: HTTP ${response.status}`);
  }

  const parsed: ChatCompletionResponse = chatCompletionResponseSchema.parse(await response.json());
  const choice = parsed.choices[0];
  const finishReason = choice.finish_reason === "length" ? "length" : "stop";
  return { rawText: choice.message.content, finishReason };
}

/**
 * RM-7 — `setTimeout` returns a handle even when created purely to build a
 * delay `Promise`; the previous inline `delay()` never captured it, so the
 * losing side of `Promise.race` left the timer running (and the event loop
 * alive) for the full `SERVER_REQUEST_BUDGET_MS` regardless of which branch
 * actually won. `cancel()` lets the caller `clearTimeout` once the race is
 * decided, whichever way.
 */
function delay(ms: number): { promise: Promise<void>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout>;
  const promise = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/**
 * I-7 can trip mid-request (a shared, process-wide counter). That is an
 * expected, catchable pipeline outcome, not a programmer error — wrapping
 * it here keeps `Result<T>` the only way this module reports failure
 * (PLAN.md §4.2: "only programmer errors throw").
 */
function tryReserveModelCall(maxPerSession: number): Result<null> {
  try {
    reserveModelCall(maxPerSession);
    return { ok: true, value: null };
  } catch (err) {
    if (err instanceof SessionCallBudgetExceededError) {
      return { ok: false, error: { code: "server_budget_exceeded", message: err.message, retryable: false } };
    }
    throw err;
  }
}

async function attemptStructuring(input: StructureInput, requestId: string): Promise<Result<StructureOutput>> {
  const env = loadEnv();
  const start = Date.now();

  const messages: ChatMessage[] = [
    { role: "system", content: STRUCTURER_SYSTEM_PROMPT },
    { role: "user", content: buildStructurerUserMessage(input.transcript) },
  ];

  let calls: 1 | 2 = 1;
  let maxTokens: number = STRUCTURER_SAMPLING_PARAMS.max_tokens;

  const firstReservation = tryReserveModelCall(env.maxLlmCallsPerSession);
  if (!firstReservation.ok) return firstReservation;

  logEvent("pipeline.structure.start", { requestId, mode: "live", model: env.featherless.model });
  let attempt = await callFeatherless(env, messages, maxTokens);
  let checked = runOutputChecks(attempt);

  if (!checked.ok && checked.error.retryable && calls < MAX_CALLS_PER_REQUEST) {
    calls = 2;
    logEvent("pipeline.structure.retry", { requestId, stage: checked.error.stage });

    let retryMessages = messages;
    if (checked.error.stage === "O-11") {
      maxTokens = STRUCTURER_RETRY_MAX_TOKENS;
    } else {
      retryMessages = [
        ...messages,
        { role: "assistant", content: attempt.rawText },
        { role: "user", content: buildRetryMessage(checked.error.issues ?? [checked.error.message]) },
      ];
    }

    const secondReservation = tryReserveModelCall(env.maxLlmCallsPerSession);
    if (!secondReservation.ok) return secondReservation;

    attempt = await callFeatherless(env, retryMessages, maxTokens);
    checked = runOutputChecks(attempt);
  }

  if (!checked.ok) {
    logEvent("pipeline.structure.err", { requestId, stage: checked.error.stage, ms: Date.now() - start });
    return {
      ok: false,
      error: {
        code: checked.error.code,
        message: checked.error.message,
        stage: checked.error.stage,
        rawText: checked.error.rawText,
        issues: checked.error.issues,
      },
    };
  }

  const { report, warnings } = applyPostValidationChecks(checked.value, input.transcript);
  logEvent("pipeline.structure.ok", { requestId, calls, ms: Date.now() - start });
  return { ok: true, value: { report, calls, warnings, ms: Date.now() - start } };
}

/**
 * SECURITY.md M-3 — `attemptStructuring` calls `callFeatherless`, which
 * throws on a non-2xx upstream response or a network/timeout error
 * (`httpClient.ts`'s `HttpTimeoutError`, whose message embeds the request
 * URL — M-4). Wrapping here is what keeps `Result<T>` the only way this
 * module ever reports failure (PLAN.md §4.2): the raw detail is logged
 * server-side, and only a fixed, generic message crosses the boundary.
 */
async function performStructuring(input: StructureInput, requestId: string): Promise<Result<StructureOutput>> {
  try {
    return await attemptStructuring(input, requestId);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Structuring request failed.";
    logEvent("pipeline.structure.err", { requestId, detail });
    return {
      ok: false,
      error: { code: "structuring_failed", message: GENERIC_STRUCTURING_ERROR_MESSAGE, retryable: true },
    };
  }
}

export const featherlessStructurer: Structurer = {
  async structure(input: StructureInput): Promise<Result<StructureOutput>> {
    const requestId = `struct_${Date.now().toString(36)}`;
    // SECURITY.md M-3 — `performStructuring` no longer rejects (it converts
    // every throw to a Result above), but the `.catch()` here is a second,
    // defensive layer so the losing `Promise.race` branch can never produce
    // an unhandled rejection even if that invariant is ever broken by a
    // future edit.
    const structuringPromise = performStructuring(input, requestId).catch((err: unknown): Result<StructureOutput> => {
      const detail = err instanceof Error ? err.message : "Structuring failed unexpectedly.";
      logEvent("pipeline.structure.err", { requestId, detail });
      return {
        ok: false,
        error: { code: "structuring_failed", message: GENERIC_STRUCTURING_ERROR_MESSAGE, retryable: true },
      };
    });

    const budgetTimer = delay(SERVER_REQUEST_BUDGET_MS);
    const budgetPromise = budgetTimer.promise.then(
      (): Result<StructureOutput> => ({
        ok: false,
        error: {
          code: "server_budget_exceeded",
          message: `Structuring exceeded the ${SERVER_REQUEST_BUDGET_MS / 1000}s server budget.`,
          retryable: false,
        },
      }),
    );

    // RM-7 — always clear the budget timer once the race settles, whichever
    // side won, so the losing branch never keeps the event loop alive for
    // the remaining balance of the 80s budget.
    try {
      return await Promise.race([structuringPromise, budgetPromise]);
    } finally {
      budgetTimer.cancel();
    }
  },
};
