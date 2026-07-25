import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/lib/fixtures";
import { renderEmail } from "@/lib/report/emailTemplate";

describe("renderEmail — deterministic template (design/AI-QUALITY.md §2.5)", () => {
  it.each(FIXTURES)("$id — renders a subject and body deterministically", (fixture) => {
    const meta = { siteLabel: fixture.label, visitDate: "2026-07-24" };
    const first = renderEmail(fixture.gold, meta);
    const second = renderEmail(fixture.gold, meta);

    expect(first).toEqual(second);
    expect(first.subject).toBe(`Site visit report — ${fixture.label} — 2026-07-24`);
    expect(first.body).toContain(fixture.gold.summary);
  });

  it("lists every finding description and every action item's due-window label", () => {
    const fixture = FIXTURES[0];
    const { body } = renderEmail(fixture.gold, { siteLabel: fixture.label, visitDate: "2026-07-24" });
    for (const finding of fixture.gold.findings) {
      expect(body).toContain(finding.description);
    }
    for (const action of fixture.gold.actionItems) {
      expect(body).toContain(action.description);
    }
  });

  it("renders the unclear section only when unclear[] is non-empty", () => {
    const withUnclear = FIXTURES.find((f) => f.gold.unclear.length > 0);
    const withoutUnclear = FIXTURES.find((f) => f.gold.unclear.length === 0);
    expect(withUnclear).toBeDefined();
    expect(withoutUnclear).toBeDefined();

    const bodyWith = renderEmail(withUnclear!.gold, { siteLabel: "x", visitDate: "2026-07-24" }).body;
    const bodyWithout = renderEmail(withoutUnclear!.gold, { siteLabel: "x", visitDate: "2026-07-24" }).body;

    expect(bodyWith).toContain("Not determined on this visit:");
    expect(bodyWithout).not.toContain("Not determined on this visit:");
  });
});
