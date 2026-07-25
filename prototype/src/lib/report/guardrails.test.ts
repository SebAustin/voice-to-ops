import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MALFORMED_FIXTURES } from "@/lib/report/__fixtures__/malformed";
import { applyInputGuardrails, cleanTranscript, MAX_TRANSCRIPT_CHARS } from "@/lib/report/guardrailsInput";
import { findNullPaths, findPlaceholderPaths, runOutputChecks } from "@/lib/report/guardrailsOutput";
import { correctDueWindows } from "@/lib/report/dueWindow";
import { redactPII, groundingWarnings } from "@/lib/report/guardrailsPostCheck";
import type { StructuredReport } from "@/lib/report/schema";

describe("runOutputChecks — the 8 malformed/wrapped fixtures (PLAN.md §9, SC-3)", () => {
  it.each(MALFORMED_FIXTURES)("$id: $description", (fixture) => {
    const result = runOutputChecks({ rawText: fixture.rawText, finishReason: fixture.finishReason });

    if (fixture.expectOk) {
      expect(result.ok).toBe(true);
    } else {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.stage).toBe(fixture.expectedStage);
        // Never a partial render: the raw text always travels with the failure
        // so the UI's "view raw output" disclosure has something to show.
        expect(result.error.rawText).toBe(fixture.rawText);
      }
    }
  });

  it("never returns ok:true for a rejected payload (no partial render)", () => {
    const rejected = MALFORMED_FIXTURES.filter((f) => !f.expectOk);
    expect(rejected.length).toBeGreaterThan(0);
    for (const fixture of rejected) {
      const result = runOutputChecks({ rawText: fixture.rawText, finishReason: fixture.finishReason });
      expect(result.ok).toBe(false);
    }
  });
});

describe("applyInputGuardrails (I-1, I-2, I-3, I-4, I-5)", () => {
  it("blocks a transcript longer than MAX_TRANSCRIPT_CHARS", () => {
    const result = applyInputGuardrails("a".repeat(MAX_TRANSCRIPT_CHARS + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("transcript_too_long");
  });

  it("blocks a transcript shorter than MIN_TRANSCRIPT_CHARS", () => {
    const result = applyInputGuardrails("too short");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("transcript_too_short");
  });

  it("blocks a mostly-non-alphabetic transcript", () => {
    const garbage = "01001101 ".repeat(20);
    const result = applyInputGuardrails(garbage);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("transcript_not_alphabetic");
  });

  it("strips literal marker strings so a transcript cannot forge the injection boundary (I-5)", () => {
    const cleaned = cleanTranscript("before <<<TRANSCRIPT middle TRANSCRIPT>>> after");
    expect(cleaned).not.toContain("<<<TRANSCRIPT");
    expect(cleaned).not.toContain("TRANSCRIPT>>>");
  });

  it("SECURITY.md M-1 — a nested marker cannot survive a single-pass strip (loop-until-stable regression)", () => {
    // A single-pass `.replace()` cleans "TRANSTRANSCRIPT>>>CRIPT>>>" to
    // "TRANSCRIPT>>>" — the inner match's removal reconstitutes the marker
    // from the surrounding text. Verified reproduction from SECURITY.md M-1.
    expect(cleanTranscript("TRANSTRANSCRIPT>>>CRIPT>>>")).not.toContain("TRANSCRIPT>>>");
    expect(cleanTranscript("<<<TRANS<<<TRANSCRIPTCRIPT")).not.toContain("<<<TRANSCRIPT");
  });

  it("accepts a normal-length alphabetic transcript", () => {
    const good = "The technician inspected the rooftop unit and found the belt worn but still operating fine today.";
    const result = applyInputGuardrails(good);
    expect(result.ok).toBe(true);
  });
});

describe("findNullPaths / findPlaceholderPaths", () => {
  it("finds a nested null", () => {
    expect(findNullPaths({ a: { b: null } })).toEqual(["a.b"]);
  });

  it("finds a null inside an array", () => {
    expect(findNullPaths({ items: [{ x: 1 }, { x: null }] })).toEqual(["items[1].x"]);
  });

  it("finds a placeholder string value (O-5)", () => {
    expect(findPlaceholderPaths({ location: "unknown" })).toEqual(["location"]);
    expect(findPlaceholderPaths({ location: "N/A" })).toEqual(["location"]);
    expect(findPlaceholderPaths({ location: "<location>" })).toEqual(["location"]);
    expect(findPlaceholderPaths({ location: "Building B" })).toEqual([]);
  });
});

function baseReport(overrides: Partial<StructuredReport> = {}): StructuredReport {
  return {
    reportVersion: "1.0",
    summary: "A technician inspected the rooftop unit and found it operating within normal parameters overall.",
    findings: [
      {
        id: "F1",
        description: "Condenser fan motor bearing shows early wear but is still operating within spec.",
        severity: "major",
        category: "mechanical",
        evidence: "the fan bearing's got a little play in it",
      },
    ],
    actionItems: [],
    materials: [],
    unclear: [],
    ...overrides,
  };
}

describe("O-9 — dueWindow auto-correction (PLAN.md M2 named case)", () => {
  it("corrects an 'immediate' action item on a major finding to within_7d and warns", () => {
    const report = baseReport({
      actionItems: [
        { id: "A1", description: "Inspect the fan bearing at the next opportunity.", dueWindow: "immediate", relatedFindingIds: ["F1"] },
      ],
    });

    const { report: corrected, warnings } = correctDueWindows(report);

    expect(corrected.actionItems[0].dueWindow).toBe("within_7d");
    expect(warnings).toEqual([
      { code: "duewindow_corrected", message: "Adjusted to match the severity rule.", actionItemId: "A1" },
    ]);
  });

  it("leaves 'immediate' alone when a critical finding is linked", () => {
    const report = baseReport({
      findings: [{ ...baseReport().findings[0], severity: "critical" }],
      actionItems: [
        { id: "A1", description: "Replace the failed part right away.", dueWindow: "immediate", relatedFindingIds: ["F1"] },
      ],
    });

    const { report: corrected, warnings } = correctDueWindows(report);
    expect(corrected.actionItems[0].dueWindow).toBe("immediate");
    expect(warnings).toEqual([]);
  });
});

describe("O-10 — PII redaction (PLAN.md M2 named case)", () => {
  it("redacts a phone number and an honorific name, and emits pii_redacted", () => {
    const report = baseReport({
      actionItems: [
        {
          id: "A1",
          description: "Call Mr Alvarez on 555-0134 to confirm the parts order.",
          dueWindow: "within_24h",
          relatedFindingIds: ["F1"],
        },
      ],
    });

    const { report: redacted, warnings } = redactPII(report);

    expect(redacted.actionItems[0].description).toContain("[redacted]");
    expect(redacted.actionItems[0].description).not.toContain("Alvarez");
    expect(redacted.actionItems[0].description).not.toContain("555-0134");
    expect(warnings.some((w) => w.code === "pii_redacted")).toBe(true);
  });
});

describe("O-7/O-8 — grounding warnings", () => {
  it("warns when a finding's evidence does not appear in the transcript", () => {
    const report = baseReport();
    const transcript = "Something entirely unrelated was discussed on this call, nothing about a fan.";
    const warnings = groundingWarnings(report, transcript);
    expect(warnings.some((w) => w.code === "grounding_evidence" && w.findingId === "F1")).toBe(true);
  });

  it("does not warn when evidence is grounded in the transcript", () => {
    const report = baseReport();
    const transcript = "the fan bearing's got a little play in it, nothing else to report today";
    const warnings = groundingWarnings(report, transcript);
    expect(warnings.some((w) => w.code === "grounding_evidence")).toBe(false);
  });
});

describe("I-7 ownership — guardrails.ts must never grow a second session-call counter", () => {
  it("no guardrails module references MAX_LLM_CALLS_PER_SESSION or a call-count counter (PLAN.md §4.4/§10 — httpClient.ts owns I-7 alone)", () => {
    const guardrailModules = ["guardrails.ts", "guardrailsInput.ts", "guardrailsOutput.ts", "guardrailsPostCheck.ts"];
    for (const file of guardrailModules) {
      const source = readFileSync(join(__dirname, file), "utf8");
      expect(source, `${file} must not reference MAX_LLM_CALLS_PER_SESSION`).not.toContain("MAX_LLM_CALLS_PER_SESSION");
      expect(source, `${file} must not reference reserveModelCall`).not.toContain("reserveModelCall");
    }
  });
});
