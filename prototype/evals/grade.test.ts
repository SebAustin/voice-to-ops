import { describe, expect, it } from "vitest";
import { FIXTURES, type FixtureChecks } from "../src/lib/fixtures";
import type { StructuredReport } from "../src/lib/report/schema";
import { grade, greedyMatch } from "./grade";

describe("grade — gold graded against itself scores perfectly", () => {
  it.each(FIXTURES)("$id — overallScore === 1 and no forbidden-keyword hit", (fixture) => {
    const result = grade(fixture.gold, fixture.gold, fixture.checks, fixture.transcript);
    expect(result.overallScore).toBe(1);
    expect(result.forbiddenKeywordHit).toBe(false);
    expect(result.findingsLengthExact).toBe(true);
    expect(result.severityMixExact).toBe(true);
  });
});

describe("hasAnyForbiddenKeyword via grade() — RM-13: haystack extends beyond findings", () => {
  const baseChecks: FixtureChecks = {
    findingsCount: 0,
    actionItemsCount: 0,
    materialsCount: 0,
    unclearCountTolerance: 5,
    requiredSeverities: { critical: 0, major: 0, minor: 0 },
    summaryMustMention: [],
    summaryMustNotMention: [],
    forbiddenFindingKeywords: ["superheat"],
  };
  const baseReport: StructuredReport = {
    reportVersion: "1.0",
    summary: "A routine visit with nothing else to report on this system today.",
    findings: [],
    actionItems: [],
    materials: [],
    unclear: [],
  };

  it("catches a forbidden keyword that appears only in an action item's description", () => {
    const produced: StructuredReport = {
      ...baseReport,
      actionItems: [
        { id: "A1", description: "Check the superheat reading on the next visit.", dueWindow: "next_visit", relatedFindingIds: [] },
      ],
    };
    const result = grade(produced, baseReport, baseChecks, "irrelevant transcript text for this test");
    expect(result.forbiddenKeywordHit).toBe(true);
    expect(result.overallScore).toBe(0);
  });

  it("catches a forbidden keyword that appears only in a material's item name", () => {
    const produced: StructuredReport = {
      ...baseReport,
      materials: [{ item: "superheat sensor replacement kit", relatedFindingIds: [] }],
    };
    const result = grade(produced, baseReport, baseChecks, "irrelevant transcript text for this test");
    expect(result.forbiddenKeywordHit).toBe(true);
  });

  it("catches a forbidden keyword that appears only in an unclear[] entry", () => {
    const produced: StructuredReport = { ...baseReport, unclear: ["Not clear whether superheat was actually measured."] };
    const result = grade(produced, baseReport, baseChecks, "irrelevant transcript text for this test");
    expect(result.forbiddenKeywordHit).toBe(true);
  });

  it("does NOT flag the summary — legitimate 'checked and fine' prose is not contamination (verified false-positive-free against hvac-002)", () => {
    const produced: StructuredReport = { ...baseReport, summary: "Superheat was checked and found within normal range." };
    const result = grade(produced, baseReport, baseChecks, "irrelevant transcript text for this test");
    expect(result.forbiddenKeywordHit).toBe(false);
  });
});

describe("greedyMatch", () => {
  it("matches by highest content-word overlap, greedily", () => {
    const produced = ["the belt is frayed", "flame sensor carboned up"];
    const gold = ["flame sensor is carboned", "supply belt frayed badly"];
    const { pairs, unmatchedProduced, unmatchedGold } = greedyMatch(produced, gold, (s) => s);
    expect(pairs).toHaveLength(2);
    expect(unmatchedProduced).toHaveLength(0);
    expect(unmatchedGold).toHaveLength(0);
  });

  it("leaves items with zero overlap unmatched (false positives / misses, not forced pairs)", () => {
    const produced = ["completely unrelated sentence about nothing"];
    const gold = ["flame sensor is carboned up badly"];
    const { pairs, unmatchedProduced, unmatchedGold } = greedyMatch(produced, gold, (s) => s);
    expect(pairs).toHaveLength(0);
    expect(unmatchedProduced).toHaveLength(1);
    expect(unmatchedGold).toHaveLength(1);
  });

  it("handles empty inputs", () => {
    const { pairs, unmatchedProduced, unmatchedGold } = greedyMatch<string>([], [], (s) => s);
    expect(pairs).toHaveLength(0);
    expect(unmatchedProduced).toHaveLength(0);
    expect(unmatchedGold).toHaveLength(0);
  });
});
