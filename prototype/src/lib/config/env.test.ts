import { describe, expect, it } from "vitest";
import { EnvConfigError, loadEnv } from "@/lib/config/env";

const base = { NODE_ENV: "test" };

describe("loadEnv — mode precedence and fail-fast (PLAN.md §4.6)", () => {
  it("defaults everything to mock when nothing is set", () => {
    const env = loadEnv(base);
    expect(env.speechmatics.mode).toBe("mock");
    expect(env.featherless.mode).toBe("mock");
  });

  it("MOCK_MODE=false flips both providers to live, given keys", () => {
    const env = loadEnv({
      ...base,
      MOCK_MODE: "false",
      SPEECHMATICS_API_KEY: "sm-key",
      FEATHERLESS_API_KEY: "ftl-key",
    });
    expect(env.speechmatics.mode).toBe("live");
    expect(env.featherless.mode).toBe("live");
  });

  it("a per-provider mode wins over MOCK_MODE", () => {
    const env = loadEnv({
      ...base,
      MOCK_MODE: "false",
      SPEECHMATICS_MODE: "mock",
      FEATHERLESS_API_KEY: "ftl-key",
    });
    expect(env.speechmatics.mode).toBe("mock");
    expect(env.featherless.mode).toBe("live");
  });

  it("fails fast when FEATHERLESS_MODE=live has no API key", () => {
    expect(() => loadEnv({ ...base, FEATHERLESS_MODE: "live" })).toThrow(EnvConfigError);
    expect(() => loadEnv({ ...base, FEATHERLESS_MODE: "live" })).toThrow(/FEATHERLESS_API_KEY/);
  });

  it("fails fast when SPEECHMATICS_MODE=live has no API key", () => {
    expect(() => loadEnv({ ...base, SPEECHMATICS_MODE: "live" })).toThrow(/SPEECHMATICS_API_KEY/);
  });

  it("defaults FEATHERLESS_MODEL to the 70B model, not the 8B", () => {
    const env = loadEnv(base);
    expect(env.featherless.model).toBe("meta-llama/Llama-3.3-70B-Instruct");
  });

  it("defaults MAX_LLM_CALLS_PER_SESSION to 25", () => {
    const env = loadEnv(base);
    expect(env.maxLlmCallsPerSession).toBe(25);
  });

  it("parses a custom MAX_LLM_CALLS_PER_SESSION", () => {
    const env = loadEnv({ ...base, MAX_LLM_CALLS_PER_SESSION: "5" });
    expect(env.maxLlmCallsPerSession).toBe(5);
  });
});
