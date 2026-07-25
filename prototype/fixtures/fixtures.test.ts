import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/lib/fixtures";
import { isEvidenceGrounded } from "@/lib/report/grounding";
import { MAX_TRANSCRIPT_CHARS, MIN_TRANSCRIPT_CHARS } from "@/lib/report/guardrailsInput";
import { structuredReportSchema } from "@/lib/report/schema";

/**
 * Fixture hygiene (design/AI-QUALITY.md §4.4). The cheapest test in the
 * suite — catches "someone edited a transcript and silently invalidated a
 * gold quote." Deliberately-invalid payloads live outside `fixtures/`
 * (`src/lib/report/__fixtures__/malformed/`), never here, or this test and
 * the guardrail tests would cancel each other out.
 */

const EMAIL_PATTERN = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/;
const PHONE_PATTERN = /\b(?:\d{3}[-.\s]?){2}\d{4}\b/;
const POSTCODE_PATTERN = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/;

describe("fixtures/ hygiene", () => {
  it("has exactly the four seeded fixtures", () => {
    expect(FIXTURES).toHaveLength(4);
  });

  it.each(FIXTURES)("$id — gold parses against structuredReportSchema", (fixture) => {
    const result = structuredReportSchema.safeParse(fixture.gold);
    expect(result.success).toBe(true);
  });

  it.each(FIXTURES)("$id — transcript length is within [MIN, MAX]_TRANSCRIPT_CHARS", (fixture) => {
    expect(fixture.transcript.length).toBeGreaterThanOrEqual(MIN_TRANSCRIPT_CHARS);
    expect(fixture.transcript.length).toBeLessThanOrEqual(MAX_TRANSCRIPT_CHARS);
  });

  it.each(FIXTURES)("$id — no PII pattern in the transcript or gold", (fixture) => {
    const haystack = JSON.stringify({ transcript: fixture.transcript, gold: fixture.gold });
    expect(haystack).not.toMatch(EMAIL_PATTERN);
    expect(haystack).not.toMatch(PHONE_PATTERN);
    expect(haystack).not.toMatch(POSTCODE_PATTERN);
  });

  it.each(FIXTURES)("$id — every gold finding's evidence is grounded in its own transcript", (fixture) => {
    for (const finding of fixture.gold.findings) {
      expect(isEvidenceGrounded(finding.evidence, fixture.transcript), `finding ${finding.id} evidence not grounded`).toBe(true);
    }
  });

  it.each(FIXTURES)("$id — finding ids are F1..Fn sequential", (fixture) => {
    const ids = fixture.gold.findings.map((f) => f.id);
    const expected = ids.map((_, i) => `F${i + 1}`);
    expect(ids).toEqual(expected);
  });

  it.each(FIXTURES)("$id — action item ids are A1..An sequential", (fixture) => {
    const ids = fixture.gold.actionItems.map((a) => a.id);
    const expected = ids.map((_, i) => `A${i + 1}`);
    expect(ids).toEqual(expected);
  });

  it.each(FIXTURES)("$id — every relatedFindingIds entry resolves to a real finding", (fixture) => {
    const findingIds = new Set(fixture.gold.findings.map((f) => f.id));
    const refs = [...fixture.gold.actionItems, ...fixture.gold.materials].flatMap((x) => x.relatedFindingIds);
    for (const ref of refs) {
      expect(findingIds.has(ref), `unresolved finding id ${ref}`).toBe(true);
    }
  });
});

describe("fixtures/ seed totals (UX-SPEC.md wireframe-data note, Round 3)", () => {
  it("totals 8 findings, 11 action items, 4 materials, 5 unclear entries across the 4 fixtures", () => {
    const totals = FIXTURES.reduce(
      (acc, f) => ({
        findings: acc.findings + f.gold.findings.length,
        actionItems: acc.actionItems + f.gold.actionItems.length,
        materials: acc.materials + f.gold.materials.length,
        unclear: acc.unclear + f.gold.unclear.length,
      }),
      { findings: 0, actionItems: 0, materials: 0, unclear: 0 },
    );

    expect(totals).toEqual({ findings: 8, actionItems: 11, materials: 4, unclear: 5 });
  });
});
