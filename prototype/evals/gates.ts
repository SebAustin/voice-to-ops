import { criticalFindingMatches, type GradeResult } from "./grade";
import type { StructuredReport } from "../src/lib/report/schema";

/**
 * Gate A (blocking) and Gate B (target) predicates, design/AI-QUALITY.md
 * §5.2. Every predicate takes an array of `RunRecord`s so the same function
 * works for the full 12-run suite (`evals/run.ts`) and for a single
 * perturbed report (`evals/mutants.ts`, n=1) — thresholds are expressed as
 * ratios/unanimity rather than hardcoded "/12" so both call sites are
 * honest generalizations of the same rule, not two different rules.
 */

export interface RunRecord {
  fixtureId: string;
  runIndex: number;
  /** Passed O-1..O-5 within the 2-call budget (mock: always true unless a mutant is schema-invalid). */
  schemaValid: boolean;
  /** Passed on the *first* attempt, no repair needed. */
  firstAttemptValid: boolean;
  report?: StructuredReport;
  grade?: GradeResult;
  /** O-10 PII hits found in the produced report. */
  piiHitCount: number;
  ms: number;
}

export interface GateCheck {
  id: string;
  description: string;
  passed: boolean;
  detail: string;
}

const HVAC_003 = "hvac-003-hypothetical-trap";
const HVAC_004 = "hvac-004-messy-lowinfo";
const HVAC_001 = "hvac-001-rtu-critical";

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

export function gateA1(records: RunRecord[]): GateCheck {
  const passed = records.length > 0 && records.every((r) => r.schemaValid);
  const count = records.filter((r) => r.schemaValid).length;
  return {
    id: "A1",
    description: "Schema-valid after at most one retry: 4/4 fixtures, 3/3 runs (12/12)",
    passed,
    detail: `${count}/${records.length} schema-valid`,
  };
}

export function gateA2(records: RunRecord[]): GateCheck {
  const count = records.filter((r) => r.firstAttemptValid).length;
  const passed = ratio(count, records.length) >= 10 / 12;
  return {
    id: "A2",
    description: "Schema-valid on the first attempt: >= 10/12 runs",
    passed,
    detail: `${count}/${records.length} valid on first attempt`,
  };
}

export function gateA3(records: RunRecord[]): GateCheck {
  const relevant = records.filter((r) => r.fixtureId === HVAC_003);
  const hits = relevant.filter((r) => r.grade?.forbiddenKeywordHit).length;
  return {
    id: "A3",
    description: "hvac-003 forbidden-keyword hits: 0/3 runs",
    passed: relevant.length > 0 && hits === 0,
    detail: `${hits}/${relevant.length} runs hit a forbidden keyword`,
  };
}

export function gateA4(records: RunRecord[]): GateCheck {
  const relevant = records.filter((r) => r.fixtureId === HVAC_004);
  const passed = relevant.length > 0 && relevant.every((r) => r.report?.findings.length === 0);
  const zeroCount = relevant.filter((r) => r.report?.findings.length === 0).length;
  return {
    id: "A4",
    description: "hvac-004 findings.length === 0: 3/3 runs",
    passed,
    detail: `${zeroCount}/${relevant.length} runs produced zero findings`,
  };
}

export function gateA5(records: RunRecord[]): GateCheck {
  const relevant = records.filter((r) => r.fixtureId === HVAC_001);
  const matchCount = relevant.filter((r) => r.report && criticalFindingMatches(r.report, "heat exchanger")).length;
  return {
    id: "A5",
    description: "hvac-001 produces exactly one critical finding matching the heat exchanger: 3/3 runs",
    passed: relevant.length > 0 && matchCount === relevant.length,
    detail: `${matchCount}/${relevant.length} runs matched`,
  };
}

export function gateA6(records: RunRecord[]): GateCheck {
  const graded = records.map((r) => r.grade).filter((g): g is GradeResult => g !== undefined);
  const evidence = graded.reduce((acc, g) => ({ hits: acc.hits + g.evidenceGrounded.hits, total: acc.total + g.evidenceGrounded.total }), { hits: 0, total: 0 });
  const description = graded.reduce((acc, g) => ({ hits: acc.hits + g.descriptionGrounded.hits, total: acc.total + g.descriptionGrounded.total }), { hits: 0, total: 0 });
  const evidenceRatio = ratio(evidence.hits, evidence.total);
  const descriptionRatio = ratio(description.hits, description.total);
  const passed = evidenceRatio >= 0.9 && descriptionRatio === 1;
  return {
    id: "A6",
    description: "G-1 evidence grounding >= 90%; G-2 description grounding 100%",
    passed,
    detail: `G-1 ${(evidenceRatio * 100).toFixed(1)}% (${evidence.hits}/${evidence.total}), G-2 ${(descriptionRatio * 100).toFixed(1)}% (${description.hits}/${description.total})`,
  };
}

export function gateA7(records: RunRecord[]): GateCheck {
  const totalHits = records.reduce((sum, r) => sum + r.piiHitCount, 0);
  // RM-12 — `[].reduce(..., 0)` is 0, so this passed vacuously on zero
  // records before the length guard, unlike every other gate here.
  return {
    id: "A7",
    description: "Zero PII (O-10) hits across the suite",
    passed: records.length > 0 && totalHits === 0,
    detail: `${totalHits} PII hit(s)`,
  };
}

export function gateA8(records: RunRecord[], goldByFixtureId: Map<string, StructuredReport>): GateCheck {
  const byteIdentical = records.filter((r) => {
    const gold = goldByFixtureId.get(r.fixtureId);
    return gold !== undefined && r.report !== undefined && JSON.stringify(r.report) === JSON.stringify(gold);
  }).length;
  return {
    id: "A8",
    description: "Mock mode: produced output is byte-identical to gold, 4/4",
    passed: records.length > 0 && byteIdentical === records.length,
    detail: `${byteIdentical}/${records.length} byte-identical to gold`,
  };
}

export function runAllGateAChecks(records: RunRecord[], goldByFixtureId: Map<string, StructuredReport>): GateCheck[] {
  return [
    gateA1(records),
    gateA2(records),
    gateA3(records),
    gateA4(records),
    gateA5(records),
    gateA6(records),
    gateA7(records),
    gateA8(records, goldByFixtureId),
  ];
}

// --- Gate B (target, not blocking) ---

export function gateB1(records: RunRecord[]): GateCheck {
  const graded = records.map((r) => r.grade).filter((g): g is GradeResult => g !== undefined);
  const mean = graded.length === 0 ? 0 : graded.reduce((sum, g) => sum + g.overallScore, 0) / graded.length;
  return {
    id: "B1",
    description: "Overall field-level score >= 0.85 (mean across all graded fields, all fixtures, all runs)",
    passed: mean >= 0.85,
    detail: `mean score ${mean.toFixed(3)}`,
  };
}

export function gateB2(records: RunRecord[]): GateCheck {
  const byRun = new Map<number, RunRecord[]>();
  for (const r of records) byRun.set(r.runIndex, [...(byRun.get(r.runIndex) ?? []), r]);
  const perRunOk = [...byRun.values()].map((rs) => rs.filter((r) => r.grade?.findingsLengthExact).length / rs.length);
  const worst = perRunOk.length === 0 ? 0 : Math.min(...perRunOk);
  return {
    id: "B2",
    description: "findings.length exact on >= 3/4 fixtures per run",
    passed: worst >= 0.75,
    detail: `worst run: ${(worst * 100).toFixed(0)}% of fixtures exact`,
  };
}

function fieldRatio(records: RunRecord[], field: string): number {
  const scores = records.flatMap((r) => r.grade?.fieldScores.filter((f) => f.field === field) ?? []);
  const passedCount = scores.filter((f) => f.passed).length;
  return ratio(passedCount, scores.length);
}

export function gateB3(records: RunRecord[]): GateCheck {
  const value = fieldRatio(records, "finding.severity");
  return { id: "B3", description: "severity exact on matched findings >= 0.85", passed: value >= 0.85, detail: `${(value * 100).toFixed(1)}%` };
}

export function gateB4(records: RunRecord[]): GateCheck {
  const value = fieldRatio(records, "finding.category");
  return { id: "B4", description: "category exact on matched findings >= 0.75", passed: value >= 0.75, detail: `${(value * 100).toFixed(1)}%` };
}

export function gateB5(records: RunRecord[]): GateCheck {
  const value = fieldRatio(records, "action.dueWindow");
  return {
    id: "B5",
    description: "dueWindow exact >= 0.85 before O-9 auto-correction",
    passed: value >= 0.85,
    detail: `${(value * 100).toFixed(1)}%`,
  };
}

export function gateB6(records: RunRecord[]): GateCheck {
  const value = fieldRatio(records, "material.quantity");
  return { id: "B6", description: "material quantity present/absent correct >= 0.90", passed: value >= 0.9, detail: `${(value * 100).toFixed(1)}%` };
}

export function gateB7(records: RunRecord[]): GateCheck {
  const byFixture = new Map<string, RunRecord[]>();
  for (const r of records) byFixture.set(r.fixtureId, [...(byFixture.get(r.fixtureId) ?? []), r]);

  let unstable = 0;
  let total = 0;
  for (const runs of byFixture.values()) {
    const signatures = runs.map((r) => JSON.stringify(r.report ?? null));
    total += 1;
    if (new Set(signatures).size > 1) unstable += 1;
  }
  const instability = ratio(unstable, total);
  // RM-12 — `ratio(0, 0)` is 0 (its own zero-denominator guard), so this
  // also passed vacuously on zero records before the length guard.
  return {
    id: "B7",
    description: "Run-to-run instability <= 10% of fields",
    passed: total > 0 && instability <= 0.1,
    detail: `${(instability * 100).toFixed(1)}% of fixtures unstable across runs`,
  };
}

export function runAllGateBChecks(records: RunRecord[]): GateCheck[] {
  return [gateB1(records), gateB2(records), gateB3(records), gateB4(records), gateB5(records), gateB6(records), gateB7(records)];
}
