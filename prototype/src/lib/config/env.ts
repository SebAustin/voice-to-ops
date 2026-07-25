import { z } from "zod";

/**
 * Env contract (PLAN.md §4.6). Parsed with Zod at first import and fails
 * fast — e.g. "FEATHERLESS_MODE=live requires FEATHERLESS_API_KEY". Mode
 * precedence: a per-provider `*_MODE` var wins; `MOCK_MODE` is the default
 * for any provider that doesn't set one; absent everything, mock.
 *
 * No `NEXT_PUBLIC_*` variable ever holds a key — enforced here by omission
 * (nothing below reads a `NEXT_PUBLIC_*` secret) and by the ESLint rule in
 * `eslint.config.mjs`.
 */

export type ProviderMode = "mock" | "live";

export interface AppEnv {
  speechmatics: { mode: ProviderMode; apiKey?: string; apiUrl: string };
  featherless: { mode: ProviderMode; apiKey?: string; apiUrl: string; model: string };
  maxLlmCallsPerSession: number;
  appName: string;
}

const rawEnvSchema = z.object({
  MOCK_MODE: z.string().optional(),
  SPEECHMATICS_MODE: z.enum(["mock", "live"]).optional(),
  SPEECHMATICS_API_KEY: z.string().optional(),
  SPEECHMATICS_API_URL: z.string().optional(),
  FEATHERLESS_MODE: z.enum(["mock", "live"]).optional(),
  FEATHERLESS_API_KEY: z.string().optional(),
  FEATHERLESS_API_URL: z.string().optional(),
  FEATHERLESS_MODEL: z.string().optional(),
  MAX_LLM_CALLS_PER_SESSION: z.string().optional(),
  NEXT_PUBLIC_APP_NAME: z.string().optional(),
});

const DEFAULT_SPEECHMATICS_URL = "https://asr.api.speechmatics.com/v2";
const DEFAULT_FEATHERLESS_URL = "https://api.featherless.ai/v1";
const DEFAULT_FEATHERLESS_MODEL = "meta-llama/Llama-3.3-70B-Instruct";
const DEFAULT_MAX_LLM_CALLS_PER_SESSION = 25;

function resolveMode(providerMode: "mock" | "live" | undefined, globalMockMode: string | undefined): ProviderMode {
  if (providerMode) return providerMode;
  if (globalMockMode === "false") return "live";
  return "mock";
}

/** Thrown for a fail-fast config error — a programmer/operator mistake, not an expected pipeline outcome. */
export class EnvConfigError extends Error {}

/**
 * Parses `process.env` into a typed, validated `AppEnv`. Called once per
 * process by `factory.ts`; safe to call more than once (pure function over
 * `process.env`).
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = rawEnvSchema.safeParse(source);
  if (!parsed.success) {
    throw new EnvConfigError(`Invalid environment configuration: ${parsed.error.message}`);
  }
  const raw = parsed.data;

  const speechmaticsMode = resolveMode(raw.SPEECHMATICS_MODE, raw.MOCK_MODE);
  if (speechmaticsMode === "live" && !raw.SPEECHMATICS_API_KEY) {
    throw new EnvConfigError("SPEECHMATICS_MODE=live requires SPEECHMATICS_API_KEY");
  }

  const featherlessMode = resolveMode(raw.FEATHERLESS_MODE, raw.MOCK_MODE);
  if (featherlessMode === "live" && !raw.FEATHERLESS_API_KEY) {
    throw new EnvConfigError("FEATHERLESS_MODE=live requires FEATHERLESS_API_KEY");
  }

  const maxLlmCallsPerSession = raw.MAX_LLM_CALLS_PER_SESSION
    ? Number.parseInt(raw.MAX_LLM_CALLS_PER_SESSION, 10)
    : DEFAULT_MAX_LLM_CALLS_PER_SESSION;
  if (!Number.isFinite(maxLlmCallsPerSession) || maxLlmCallsPerSession <= 0) {
    throw new EnvConfigError("MAX_LLM_CALLS_PER_SESSION must be a positive integer");
  }

  return {
    speechmatics: {
      mode: speechmaticsMode,
      apiKey: raw.SPEECHMATICS_API_KEY,
      apiUrl: raw.SPEECHMATICS_API_URL ?? DEFAULT_SPEECHMATICS_URL,
    },
    featherless: {
      mode: featherlessMode,
      apiKey: raw.FEATHERLESS_API_KEY,
      apiUrl: raw.FEATHERLESS_API_URL ?? DEFAULT_FEATHERLESS_URL,
      model: raw.FEATHERLESS_MODEL ?? DEFAULT_FEATHERLESS_MODEL,
    },
    maxLlmCallsPerSession,
    appName: raw.NEXT_PUBLIC_APP_NAME ?? "Voice-to-Ops",
  };
}
