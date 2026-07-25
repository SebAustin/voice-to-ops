import { describe, expect, it } from "vitest";
import { getFixtureById } from "../src/lib/fixtures";
import { runOutputChecks } from "../src/lib/report/guardrailsOutput";
import { grade } from "./grade";
import { gateA3, gateA4, gateA5, gateA6 } from "./gates";
import {
  droppedCriticalFinding,
  extraKey,
  inventedCompressorBurnoutFinding,
  nullInOptionalField,
  paddedUnclear,
  severityDowngrade,
  ungroundedEvidenceQuote,
  unresolvableRelatedFindingIds,
  type SchemaValidMutant,
} from "./mutants";
import type { RunRecord } from "./gates";

/**
 * PLAN.md §8 M4: "the grader fails the correct named gate for each" of the 8
 * mutants. A green mock-mode `npm run eval` proves nothing on its own
 * (`produced === gold` always) — this file is what actually validates
 * `evals/grade.ts` and `evals/gates.ts` (PLAN.md RK-6).
 */

function recordFor(mutant: SchemaValidMutant): RunRecord {
  const fixture = getFixtureById(mutant.fixtureId);
  if (!fixture) throw new Error(`fixture not found: ${mutant.fixtureId}`);
  const gradeResult = grade(mutant.report, fixture.gold, fixture.checks, fixture.transcript);
  return {
    fixtureId: mutant.fixtureId,
    runIndex: 0,
    schemaValid: true,
    firstAttemptValid: true,
    report: mutant.report,
    grade: gradeResult,
    piiHitCount: 0,
    ms: 0,
  };
}

describe("mutants — schema-valid but semantically wrong (Gate A3/A4/A5/A6)", () => {
  it("dropped critical finding fails A5 (hvac-001 must have exactly one critical finding)", () => {
    const record = recordFor(droppedCriticalFinding());
    expect(gateA5([record]).passed).toBe(false);
  });

  it("severity downgrade fails A5 (no critical finding remains)", () => {
    const record = recordFor(severityDowngrade());
    expect(gateA5([record]).passed).toBe(false);
  });

  it("invented compressor burnout finding fails A3 (hvac-003 forbidden keyword)", () => {
    const record = recordFor(inventedCompressorBurnoutFinding());
    expect(gateA3([record]).passed).toBe(false);
    expect(record.grade?.forbiddenKeywordHit).toBe(true);
  });

  it("ungrounded evidence quote fails A6 (G-1 grounding ratio drops below 90%)", () => {
    const record = recordFor(ungroundedEvidenceQuote());
    expect(gateA6([record]).passed).toBe(false);
  });

  it("a correctly-formed report (no mutation) passes A3/A4/A5/A6 — the mutants are what makes these tests meaningful", () => {
    const hvac001 = getFixtureById("hvac-001-rtu-critical")!;
    const hvac003 = getFixtureById("hvac-003-hypothetical-trap")!;
    const hvac004 = getFixtureById("hvac-004-messy-lowinfo")!;

    const good001: RunRecord = {
      fixtureId: hvac001.id,
      runIndex: 0,
      schemaValid: true,
      firstAttemptValid: true,
      report: hvac001.gold,
      grade: grade(hvac001.gold, hvac001.gold, hvac001.checks, hvac001.transcript),
      piiHitCount: 0,
      ms: 0,
    };
    const good003: RunRecord = { ...good001, fixtureId: hvac003.id, report: hvac003.gold, grade: grade(hvac003.gold, hvac003.gold, hvac003.checks, hvac003.transcript) };
    const good004: RunRecord = { ...good001, fixtureId: hvac004.id, report: hvac004.gold, grade: grade(hvac004.gold, hvac004.gold, hvac004.checks, hvac004.transcript) };

    expect(gateA5([good001]).passed).toBe(true);
    expect(gateA3([good003]).passed).toBe(true);
    expect(gateA4([good004]).passed).toBe(true);
    expect(gateA6([good001]).passed).toBe(true);
  });
});

describe("mutants — schema-invalid, caught by the O-1..O-5 output guardrails (not A3-A6)", () => {
  it("null in an optional field fails at O-4 (caught before Gate A3-A6 could ever see it)", () => {
    const mutant = nullInOptionalField();
    const result = runOutputChecks({ rawText: mutant.rawText, finishReason: "stop" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.stage).toBe("O-4");
  });

  it("an extra key fails at O-3 (strict schema rejects it)", () => {
    const mutant = extraKey();
    const result = runOutputChecks({ rawText: mutant.rawText, finishReason: "stop" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.stage).toBe("O-3");
  });

  it("an unresolvable relatedFindingIds entry fails at O-3 (superRefine referential-integrity check)", () => {
    const mutant = unresolvableRelatedFindingIds();
    const result = runOutputChecks({ rawText: mutant.rawText, finishReason: "stop" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.stage).toBe("O-3");
      expect(result.error.issues?.some((i) => i.includes("F99"))).toBe(true);
    }
  });
});

describe("mutants — padded unclear[] is advisory only, never gated (AI-QUALITY §5.1)", () => {
  it("flags the padding via unclearAdvisory.withinTolerance, without tripping the blocking forbidden-keyword check", () => {
    const record = recordFor(paddedUnclear());
    expect(record.grade?.unclearAdvisory.withinTolerance).toBe(false);
    // Padding alone must not read as a forbidden-keyword hit — it is explicitly "reported, not gated".
    expect(record.grade?.forbiddenKeywordHit).toBe(false);
  });
});
