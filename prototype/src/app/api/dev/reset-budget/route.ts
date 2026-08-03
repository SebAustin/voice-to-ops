import { resetModelCallCount } from "@/lib/providers/httpClient";

/**
 * `POST /api/dev/reset-budget` — RH-4 (reviews/2026-07-26-full-review.md).
 *
 * The I-7 model-call counter (`httpClient.ts`) is a single **per-process**
 * counter, shared across every concurrent request this server process
 * handles, and it never resets itself by design (PLAN.md §4.4/§10 — the cap
 * protects a single shared demo credit, and this fix does not raise it or
 * change its semantics). In production that means an exhausted budget
 * persists until the process restarts, which is the correct fail-safe
 * default. This route is a controlled escape hatch for local development —
 * clearing the counter without a full server restart while iterating on the
 * demo — and is never available outside development.
 */
export async function POST(): Promise<Response> {
  if (process.env.NODE_ENV === "production") {
    return Response.json(
      { ok: false, error: { code: "not_implemented", message: "Not available in production." } },
      { status: 404 },
    );
  }
  resetModelCallCount();
  return Response.json({ ok: true, value: { reset: true } });
}
