import { describe, expect, it } from "vitest";
import { FIXTURES } from "../src/lib/fixtures";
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
