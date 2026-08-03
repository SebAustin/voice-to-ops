import { getFixtureById } from "@/lib/fixtures";
import { logEvent } from "@/lib/log";
import { getMalformedFixtureById } from "@/lib/report/__fixtures__/malformed";
import { applyPostValidationChecks } from "@/lib/report/guardrailsPostCheck";
import { runOutputChecks } from "@/lib/report/guardrailsOutput";
import type { StructuredReport } from "@/lib/report/schema";
import type { Result, StructureInput, StructureOutput, Structurer } from "@/lib/providers/types";

/** Prefix reserved for exercising the malformed-output error panel through the real
 * route handler, without a live model — see `src/lib/report/__fixtures__/malformed`. */
const MALFORMED_PREFIX = "malformed:";

const NO_MATCH_REPORT: StructuredReport = {
  reportVersion: "1.0" as const,
  summary: "No fixture matched this transcript in mock mode, so no structured content could be produced.",
  findings: [],
  actionItems: [],
  materials: [],
  unclear: ["Mock mode has no live model to structure an unrecognized transcript."],
};

/**
 * Mock Featherless adapter (design/AI-QUALITY.md §4.5). Returns `gold`
 * byte-identically for a known fixture id — no rule-based "sort of"
 * extraction, which would give false confidence and diverge from the gold
 * the evals grade against. For an unknown transcript, returns a fixed
 * `no-match` report and logs accordingly.
 */
export const mockStructurer: Structurer = {
  async structure(input: StructureInput): Promise<Result<StructureOutput>> {
    const start = Date.now();
    logEvent("pipeline.structure.start", { mode: "mock", fixtureId: input.fixtureId });

    if (input.fixtureId?.startsWith(MALFORMED_PREFIX)) {
      const malformedId = input.fixtureId.slice(MALFORMED_PREFIX.length);
      const malformed = getMalformedFixtureById(malformedId);
      if (!malformed) {
        return { ok: false, error: { code: "no_fixture_matched", message: `Unknown malformed fixture "${malformedId}".` } };
      }
      const result = runOutputChecks({ rawText: malformed.rawText, finishReason: malformed.finishReason });
      logEvent(result.ok ? "pipeline.structure.ok" : "pipeline.structure.err", { mode: "mock", ms: Date.now() - start });
      if (!result.ok) {
        return { ok: false, error: { ...result.error, message: result.error.message } };
      }
      const { report, warnings } = applyPostValidationChecks(result.value, input.transcript);
      return { ok: true, value: { report, calls: 1, warnings, ms: Date.now() - start } };
    }

    const fixture = input.fixtureId ? getFixtureById(input.fixtureId) : undefined;
    if (!fixture) {
      console.log("[MOCK] no fixture matched");
      logEvent("pipeline.structure.ok", { mode: "mock", ms: Date.now() - start, noMatch: true });
      return { ok: true, value: { report: NO_MATCH_REPORT, calls: 1, warnings: [], ms: Date.now() - start } };
    }

    console.log(`[MOCK] Featherless call skipped — returning gold report for "${fixture.id}"`);
    logEvent("pipeline.structure.ok", { mode: "mock", ms: Date.now() - start });
    // RM-8 — previously returned `fixture.gold` completely bypassing
    // `applyPostValidationChecks` (O-9/O-10/O-7/O-8), unlike every other
    // structurer path (live, and the malformed-demo path above). That meant
    // a live-transcribe + mock-structure combination could show gold
    // findings as ungrounded against the *real* transcript with zero
    // warnings — a false "everything's fine" signal. Gold fixtures are
    // hand-authored to be fully grounded in their own transcript
    // (`fixtures.test.ts`), so running the real checks here is expected to
    // be a no-op for the standard demo path and only starts emitting
    // warnings if that grounding assumption is ever violated — which is
    // exactly the real signal this fix is meant to surface.
    const { report, warnings } = applyPostValidationChecks(fixture.gold, input.transcript);
    return { ok: true, value: { report, calls: 1, warnings, ms: Date.now() - start } };
  },
};
