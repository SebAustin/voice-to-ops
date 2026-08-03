/**
 * RM-9 (reviews/2026-07-26-full-review.md) — `env.ts`'s own docstring
 * promises env validation is "fail-fast at import," but nothing actually
 * called `loadEnv()` until the first request that happened to need it
 * (`factory.ts`'s `getTranscriber()`/`getStructurer()`, called per-request).
 * A live-mode misconfiguration therefore surfaced mid-demo, on whatever
 * request triggered it first, as the same generic "temporarily unavailable"
 * copy as a real transient outage (`config_error` now renders distinct copy
 * for this — see the route handlers' `EnvConfigError` branches).
 *
 * Next.js's `register()` hook runs once when a new server instance starts
 * and must complete before the server accepts any request — this is
 * genuinely the "startup" moment `env.ts` already promised, verified
 * against `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`
 * (stable since Next 15, no experimental flag needed on this Next 16 app).
 */
export async function register(): Promise<void> {
  // Route handlers run in the Node runtime here; nothing meaningful to
  // validate in an Edge runtime invocation of this hook.
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { loadEnv } = await import("@/lib/config/env");
  loadEnv();
}
