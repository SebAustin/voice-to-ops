import { describe, expect, it } from "vitest";
import {
  gateA1,
  gateA3,
  gateA4,
  gateA7,
  gateB1,
  gateB7,
  runAllGateAChecks,
  runAllGateBChecks,
  type RunRecord,
} from "./gates";
import type { GradeResult } from "./grade";
import type { StructuredReport } from "../src/lib/report/schema";

function minimalGrade(overrides: Partial<GradeResult> = {}): GradeResult {
  return {
    fieldScores: [],
    overallScore: 1,
    forbiddenKeywordHit: false,
    findingsLengthExact: true,
    severityMixExact: true,
    evidenceGrounded: { hits: 0, total: 0 },
    descriptionGrounded: { hits: 0, total: 0 },
    unclearAdvisory: { producedCount: 0, goldCount: 0, withinTolerance: true },
    ...overrides,
  };
}

/**
 * RM-12 (reviews/2026-07-26-full-review.md) — A7 and B7 previously passed
 * vacuously on zero records (`[].reduce(..., 0) === 0`, and `ratio(0, 0)`
 * is itself 0 via its own zero-denominator guard), unlike every other gate
 * in this file, which all guard `records.length > 0` explicitly. No
 * `gates.test.ts` existed before this fix — added here as the layer that
 * would have caught it.
 */

function record(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    fixtureId: "hvac-001-rtu-critical",
    runIndex: 0,
    schemaValid: true,
    firstAttemptValid: true,
    piiHitCount: 0,
    ms: 1000,
    ...overrides,
  };
}

describe("gateA7 — zero PII hits", () => {
  it("fails (not vacuously passes) on an empty record set", () => {
    expect(gateA7([]).passed).toBe(false);
  });

  it("passes when every record has zero PII hits", () => {
    expect(gateA7([record({ piiHitCount: 0 }), record({ piiHitCount: 0 })]).passed).toBe(true);
  });

  it("fails when any record has a PII hit", () => {
    expect(gateA7([record({ piiHitCount: 0 }), record({ piiHitCount: 1 })]).passed).toBe(false);
  });
});

describe("gateB7 — run-to-run instability", () => {
  it("fails (not vacuously passes) on an empty record set", () => {
    expect(gateB7([]).passed).toBe(false);
  });

  it("passes when every run of a fixture produces an identical report", () => {
    const report: StructuredReport = {
      reportVersion: "1.0",
      summary: "s".repeat(20),
      findings: [],
      actionItems: [],
      materials: [],
      unclear: [],
    };
    const records = [
      record({ runIndex: 0, report }),
      record({ runIndex: 1, report }),
      record({ runIndex: 2, report }),
    ];
    expect(gateB7(records).passed).toBe(true);
  });

  it("fails when a fixture's runs disagree on the produced report", () => {
    const reportA: StructuredReport = {
      reportVersion: "1.0",
      summary: "a".repeat(20),
      findings: [],
      actionItems: [],
      materials: [],
      unclear: [],
    };
    const reportB: StructuredReport = { ...reportA, summary: "b".repeat(20) };
    const records = [record({ runIndex: 0, report: reportA }), record({ runIndex: 1, report: reportB })];
    expect(gateB7(records).passed).toBe(false);
  });
});

describe("gateA1 — schema-valid after at most one retry", () => {
  it("fails on an empty record set", () => {
    expect(gateA1([]).passed).toBe(false);
  });

  it("passes only when every record is schema-valid", () => {
    expect(gateA1([record({ schemaValid: true }), record({ schemaValid: true })]).passed).toBe(true);
    expect(gateA1([record({ schemaValid: true }), record({ schemaValid: false })]).passed).toBe(false);
  });
});

describe("gateA3 — hvac-003 forbidden-keyword hits", () => {
  it("fails when there are no hvac-003 records at all (nothing to grade)", () => {
    expect(gateA3([record({ fixtureId: "hvac-001-rtu-critical" })]).passed).toBe(false);
  });

  it("passes when every hvac-003 run has no forbidden-keyword hit", () => {
    const records = [
      record({ fixtureId: "hvac-003-hypothetical-trap", grade: minimalGrade({ forbiddenKeywordHit: false }) }),
    ];
    expect(gateA3(records).passed).toBe(true);
  });
});

describe("gateA4 — hvac-004 produces zero findings", () => {
  const zeroFindingsReport: StructuredReport = {
    reportVersion: "1.0",
    summary: "s".repeat(20),
    findings: [],
    actionItems: [],
    materials: [],
    unclear: ["one", "two"],
  };

  it("fails when there are no hvac-004 records at all", () => {
    expect(gateA4([record({ fixtureId: "hvac-001-rtu-critical" })]).passed).toBe(false);
  });

  it("passes when every hvac-004 run has zero findings", () => {
    const records = [record({ fixtureId: "hvac-004-messy-lowinfo", report: zeroFindingsReport })];
    expect(gateA4(records).passed).toBe(true);
  });
});

describe("gateB1 — mean overall score threshold", () => {
  it("fails on an empty record set (mean defaults to 0, below the 0.85 threshold)", () => {
    expect(gateB1([]).passed).toBe(false);
  });
});

describe("runAllGateAChecks / runAllGateBChecks — all-empty run never reports green", () => {
  it("every Gate A check fails on a completely empty run (no vacuous passes anywhere)", () => {
    const checks = runAllGateAChecks([], new Map());
    expect(checks.every((c) => !c.passed)).toBe(true);
  });

  it("every Gate B check fails on a completely empty run", () => {
    const checks = runAllGateBChecks([]);
    expect(checks.every((c) => !c.passed)).toBe(true);
  });
});
