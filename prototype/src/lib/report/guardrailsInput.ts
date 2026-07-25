import type { Result } from "@/lib/providers/types";

/**
 * Input boundary guardrails (design/AI-QUALITY.md §4.1), owned by this
 * module — I-1..I-6. **I-7 (the per-session call cap) deliberately lives in
 * `src/lib/providers/httpClient.ts` (M5), not here**: it is a transport-layer
 * counter, and duplicating it here would give two counters that disagree
 * (PLAN.md §4.4, AI-QUALITY.md §4.1).
 */

/** I-1 */
export const MAX_TRANSCRIPT_CHARS = 6000;
/** I-2 */
export const MIN_TRANSCRIPT_CHARS = 60;
/** I-4 — reject if more than this fraction of characters are non-alphabetic. */
const MAX_NON_ALPHABETIC_RATIO = 0.6;

/** The injection boundary markers (I-5) — stripped from input so they cannot be closed early. */
const TRANSCRIPT_MARKERS = /<<<TRANSCRIPT|TRANSCRIPT>>>/g;

/** A hard ceiling on strip iterations — a real transcript never nests the
 * marker deeply; this only guards against a pathological adversarial input
 * spinning the loop, and never fires in practice (§ M-1 fix, SECURITY.md). */
const MAX_MARKER_STRIP_PASSES = 50;

/**
 * I-5 — single-pass `.replace()` is forgeable: a nested payload like
 * `"TRANSTRANSCRIPT>>>CRIPT>>>"` cleans to `"TRANSCRIPT>>>"` in one pass,
 * reconstituting the very marker the strip was meant to remove (SECURITY.md
 * M-1). Loop until the string stops changing so a forged marker cannot
 * survive by nesting.
 */
function stripTranscriptMarkers(raw: string): string {
  let current = raw;
  for (let pass = 0; pass < MAX_MARKER_STRIP_PASSES; pass += 1) {
    const next = current.replace(TRANSCRIPT_MARKERS, "");
    if (next === current) return next;
    current = next;
  }
  return current;
}

/**
 * I-3 + I-5 — deterministic cleanup, never a failure on its own: strip
 * control characters, normalize line endings, collapse excess blank lines,
 * and strip literal marker strings so a transcript cannot forge the
 * boundary the system prompt relies on to treat it as data (I-6's
 * counterpart on the input side).
 */
export function cleanTranscript(raw: string): string {
  return stripTranscriptMarkers(
    raw
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function nonAlphabeticRatio(s: string): number {
  if (s.length === 0) return 1;
  const nonAlpha = s.replace(/[a-zA-Z\s]/g, "").length;
  return nonAlpha / s.length;
}

export interface InputGuardrailFailure {
  code: "transcript_too_long" | "transcript_too_short" | "transcript_not_alphabetic";
  message: string;
}

/**
 * I-1, I-2, I-4 (BLOCK) applied after I-3/I-5 cleanup. Never truncates
 * silently — an over-length transcript is a visible block, because a
 * dropped tail is a dropped critical finding.
 */
export function applyInputGuardrails(raw: string): Result<string, InputGuardrailFailure> {
  const clean = cleanTranscript(raw);

  if (clean.length > MAX_TRANSCRIPT_CHARS) {
    return {
      ok: false,
      error: {
        code: "transcript_too_long",
        message: "Transcript too long — split this dictation into separate site notes.",
      },
    };
  }
  if (clean.length < MIN_TRANSCRIPT_CHARS) {
    return {
      ok: false,
      error: { code: "transcript_too_short", message: "Transcript is too short to structure." },
    };
  }
  if (nonAlphabeticRatio(clean) > MAX_NON_ALPHABETIC_RATIO) {
    return {
      ok: false,
      error: {
        code: "transcript_not_alphabetic",
        message: "This doesn't look like readable text — check the file and try again.",
      },
    };
  }
  return { ok: true, value: clean };
}
