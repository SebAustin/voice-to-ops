import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getModelCallCount, reserveModelCall, resetModelCallCount } from "@/lib/providers/httpClient";
import { POST } from "./route";

/**
 * RH-4 (reviews/2026-07-26-full-review.md) — the dev-only reset escape
 * hatch for the per-process I-7 counter: available in development, a 404 in
 * production, and it actually resets the counter it claims to.
 */
describe("POST /api/dev/reset-budget", () => {
  beforeEach(() => resetModelCallCount());
  afterEach(() => {
    vi.unstubAllEnvs();
    resetModelCallCount();
  });

  it("resets the per-process model-call counter back to zero", async () => {
    reserveModelCall(25);
    reserveModelCall(25);
    expect(getModelCallCount()).toBe(2);

    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, value: { reset: true } });
    expect(getModelCallCount()).toBe(0);
  });

  it("is a 404 in production — never available outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    reserveModelCall(25);

    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.ok).toBe(false);
    // Production is not silently reset just because the route was hit.
    expect(getModelCallCount()).toBe(1);
  });
});
