import { afterEach, describe, expect, it, vi } from "vitest";
import { mockStructurer } from "@/lib/providers/mockStructurer";
import { mockTranscriber } from "@/lib/providers/mockTranscriber";

describe("factory — the only place that reads provider mode (PLAN.md §4.2, SC-5)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("returns the mock transcriber/structurer when nothing is configured", async () => {
    const { getTranscriber, getStructurer } = await import("@/lib/providers/factory");
    expect(getTranscriber()).toBe(mockTranscriber);
    expect(getStructurer()).toBe(mockStructurer);
  });

  it("returns the live Speechmatics adapter for SPEECHMATICS_MODE=live", async () => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.stubEnv("SPEECHMATICS_API_KEY", "test-key-value-long-enough");
    vi.resetModules();
    const { getTranscriber } = await import("@/lib/providers/factory");
    const { speechmaticsTranscriber } = await import("@/lib/providers/speechmaticsTranscriber");
    expect(getTranscriber()).toBe(speechmaticsTranscriber);
  });

  it("returns the live Featherless adapter for FEATHERLESS_MODE=live", async () => {
    vi.stubEnv("FEATHERLESS_MODE", "live");
    vi.stubEnv("FEATHERLESS_API_KEY", "test-key-value-long-enough");
    vi.resetModules();
    const { getStructurer } = await import("@/lib/providers/factory");
    const { featherlessStructurer } = await import("@/lib/providers/featherlessStructurer");
    expect(getStructurer()).toBe(featherlessStructurer);
  });

  it("fails fast (via env.ts) for SPEECHMATICS_MODE=live with no key", async () => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.resetModules();
    const { getTranscriber } = await import("@/lib/providers/factory");
    expect(() => getTranscriber()).toThrow(/SPEECHMATICS_API_KEY/);
  });

  it("fails fast (via env.ts) for FEATHERLESS_MODE=live with no key", async () => {
    vi.stubEnv("FEATHERLESS_MODE", "live");
    vi.resetModules();
    const { getStructurer } = await import("@/lib/providers/factory");
    expect(() => getStructurer()).toThrow(/FEATHERLESS_API_KEY/);
  });
});
