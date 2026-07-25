import { loadEnv } from "@/lib/config/env";
import { mockStructurer } from "@/lib/providers/mockStructurer";
import { mockTranscriber } from "@/lib/providers/mockTranscriber";
import type { Structurer, Transcriber } from "@/lib/providers/types";

/**
 * The **only** place that reads provider mode (PLAN.md §4.2, SC-5 — one
 * file, two switches). Swapping mock <-> live is a config flip here, never a
 * scattered `if` elsewhere.
 *
 * Live adapters (`speechmaticsTranscriber.ts`, `featherlessStructurer.ts`)
 * ship in M5. Requesting live mode before then fails fast and honestly
 * rather than silently falling back to mock, which would misrepresent SC-5.
 */

export function getTranscriber(): Transcriber {
  const env = loadEnv();
  if (env.speechmatics.mode === "live") {
    throw new Error(
      "SPEECHMATICS_MODE=live requires the live adapter shipped in PLAN.md milestone M5, which is not yet built.",
    );
  }
  return mockTranscriber;
}

export function getStructurer(): Structurer {
  const env = loadEnv();
  if (env.featherless.mode === "live") {
    throw new Error(
      "FEATHERLESS_MODE=live requires the live adapter shipped in PLAN.md milestone M5, which is not yet built.",
    );
  }
  return mockStructurer;
}
