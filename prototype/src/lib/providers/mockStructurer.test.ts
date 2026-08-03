import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/lib/fixtures";
import { MALFORMED_FIXTURES } from "@/lib/report/__fixtures__/malformed";
import { mockStructurer } from "@/lib/providers/mockStructurer";

describe("mockStructurer — byte-identical to gold (design/AI-QUALITY.md §4.5, Gate A8)", () => {
  it.each(FIXTURES)("$id — returns gold verbatim", async (fixture) => {
    const result = await mockStructurer.structure({ transcript: fixture.transcript, fixtureId: fixture.id });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.report).toEqual(fixture.gold);
      expect(result.value.calls).toBe(1);
      expect(result.value.warnings).toEqual([]);
    }
  });

  it.each(FIXTURES)(
    "RM-8 — $id genuinely runs applyPostValidationChecks (new object identity), not a bypass that only happens to match gold",
    async (fixture) => {
      const result = await mockStructurer.structure({ transcript: fixture.transcript, fixtureId: fixture.id });
      expect(result.ok).toBe(true);
      // O-9/O-10 (correctDueWindows/redactPII) always construct a fresh
      // object via spread, even when nothing needed correcting — reference
      // inequality here is the signal that the real pipeline ran (content
      // still matches gold exactly, asserted above), not that this path
      // still quietly short-circuits around it.
      if (result.ok) expect(result.value.report).not.toBe(fixture.gold);
    },
  );

  it("returns a fixed no-match report for an unrecognized fixture id", async () => {
    const result = await mockStructurer.structure({ transcript: "some transcript text here", fixtureId: "not-a-real-fixture" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.report.findings).toEqual([]);
      expect(result.value.report.unclear.length).toBeGreaterThan(0);
    }
  });

  it("returns a fixed no-match report when no fixtureId is given at all", async () => {
    const result = await mockStructurer.structure({ transcript: "some transcript text here" });
    expect(result.ok).toBe(true);
  });

  describe("malformed:<id> — exercises the real error path with no live model", () => {
    it.each(MALFORMED_FIXTURES)("$id", async (fixture) => {
      const result = await mockStructurer.structure({
        transcript: "irrelevant for this path",
        fixtureId: `malformed:${fixture.id}`,
      });
      expect(result.ok).toBe(fixture.expectOk);
    });

    it("reports no_fixture_matched for an unknown malformed id", async () => {
      const result = await mockStructurer.structure({ transcript: "x", fixtureId: "malformed:does-not-exist" });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("no_fixture_matched");
    });
  });
});
