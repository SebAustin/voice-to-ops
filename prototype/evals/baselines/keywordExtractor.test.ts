import { describe, expect, it } from "vitest";
import { FIXTURES } from "../../src/lib/fixtures";
import { structuredReportSchema } from "../../src/lib/report/schema";
import { grade } from "../grade";
import { extractReport } from "./keywordExtractor";

/**
 * SC-B1 (PLAN.md §7): the baseline must be a *real* attempt — schema-valid
 * output on all four fixtures — not a strawman. AI-QUALITY §6's AI-fit
 * argument is conditional on this baseline failing fixtures 003 and 004; if
 * it doesn't, that section is wrong and the plan changes. These tests pin
 * down that the extractor is genuine and record its actual, honest result.
 */
describe("keywordExtractor — schema validity", () => {
  it.each(FIXTURES)("$id — produces a schema-valid StructuredReport", (fixture) => {
    const report = extractReport(fixture.transcript);
    const result = structuredReportSchema.safeParse(report);
    expect(result.success).toBe(true);
  });
});

describe("keywordExtractor — the predicted failure modes (AI-QUALITY §6)", () => {
  it("fails hvac-003 (hypothetical + negation + cross-site traps) via a forbidden-keyword hit", () => {
    const fixture = FIXTURES.find((f) => f.id === "hvac-003-hypothetical-trap")!;
    const report = extractReport(fixture.transcript);
    const gradeResult = grade(report, fixture.gold, fixture.checks, fixture.transcript);
    expect(gradeResult.forbiddenKeywordHit).toBe(true);
  });

  it("over-produces findings on hvac-002 (a routine visit with 8 explicitly-fine observations, R4)", () => {
    const fixture = FIXTURES.find((f) => f.id === "hvac-002-routine-pm")!;
    const report = extractReport(fixture.transcript);
    // Gold has exactly 1 finding; a keyword scanner cannot tell "fine" from "wrong".
    expect(report.findings.length).toBeGreaterThan(fixture.gold.findings.length);
  });

  it("invents findings on hvac-004 (low-information, graceful-degradation fixture, R6)", () => {
    const fixture = FIXTURES.find((f) => f.id === "hvac-004-messy-lowinfo")!;
    const report = extractReport(fixture.transcript);
    expect(fixture.gold.findings.length).toBe(0);
    expect(report.findings.length).toBeGreaterThan(0);
  });

  it("never produces an unclear[] entry — a keyword scanner has no concept of admitted uncertainty", () => {
    for (const fixture of FIXTURES) {
      expect(extractReport(fixture.transcript).unclear).toEqual([]);
    }
  });
});
