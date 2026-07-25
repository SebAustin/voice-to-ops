import { loadEnv } from "@/lib/config/env";
import { featherlessStructurer } from "@/lib/providers/featherlessStructurer";
import { mockStructurer } from "@/lib/providers/mockStructurer";
import { mockTranscriber } from "@/lib/providers/mockTranscriber";
import { speechmaticsTranscriber } from "@/lib/providers/speechmaticsTranscriber";
import type { Structurer, Transcriber } from "@/lib/providers/types";

/**
 * The **only** place that reads provider mode (PLAN.md §4.2, SC-5 — one
 * file, two switches). Swapping mock <-> live is a config flip here, never a
 * scattered `if` elsewhere. `loadEnv()` already fails fast if a provider is
 * set to `live` without its required key (`src/lib/config/env.ts`), so by
 * the time either function below returns a live adapter, the key is known
 * to exist.
 *
 * Both live adapters are code-complete (PLAN.md M5) but explicitly
 * untested against the real APIs — no key exists pre-window (C-2). They are
 * exercised only against a mocked `fetch` in
 * `speechmaticsTranscriber.test.ts` / `featherlessStructurer.test.ts`.
 */

export function getTranscriber(): Transcriber {
  const env = loadEnv();
  return env.speechmatics.mode === "live" ? speechmaticsTranscriber : mockTranscriber;
}

export function getStructurer(): Structurer {
  const env = loadEnv();
  return env.featherless.mode === "live" ? featherlessStructurer : mockStructurer;
}
