import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * RM-9 — env validation actually runs at server startup, not lazily on the
 * first request that happens to need it.
 */
describe("register (RM-9 — env validated once at server startup)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("does not throw with a default (mock) configuration — zero env, zero keys, SC-1", async () => {
    const { register } = await import("@/instrumentation");
    await expect(register()).resolves.toBeUndefined();
  });

  it("throws EnvConfigError at startup when a required live-mode key is missing", async () => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.resetModules();
    const { register } = await import("@/instrumentation");
    await expect(register()).rejects.toThrow(/SPEECHMATICS_API_KEY/);
  });

  it("is a no-op on the edge runtime (nothing in this app's route handlers runs there)", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("SPEECHMATICS_MODE", "live"); // would throw if the edge guard didn't short-circuit first
    vi.resetModules();
    const { register } = await import("@/instrumentation");
    await expect(register()).resolves.toBeUndefined();
  });
});
