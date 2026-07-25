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

  it("throws a clear, honest error for SPEECHMATICS_MODE=live (no M5 adapter yet)", async () => {
    vi.stubEnv("SPEECHMATICS_MODE", "live");
    vi.stubEnv("SPEECHMATICS_API_KEY", "test-key-value-long-enough");
    vi.resetModules();
    const { getTranscriber } = await import("@/lib/providers/factory");
    expect(() => getTranscriber()).toThrow(/M5/);
  });

  it("throws a clear, honest error for FEATHERLESS_MODE=live (no M5 adapter yet)", async () => {
    vi.stubEnv("FEATHERLESS_MODE", "live");
    vi.stubEnv("FEATHERLESS_API_KEY", "test-key-value-long-enough");
    vi.resetModules();
    const { getStructurer } = await import("@/lib/providers/factory");
    expect(() => getStructurer()).toThrow(/M5/);
  });
});
