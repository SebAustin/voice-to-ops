import { getFixtureById } from "../src/lib/fixtures";
import type { StructuredReport } from "../src/lib/report/schema";

/**
 * The 8 deliberately-perturbed reports named in PLAN.md §8 M4. Mock mode
 * makes `produced === gold` trivially, so these are what actually prove the
 * grader/guardrail pipeline detects what it claims to (`evals/grader.test.ts`;
 * PLAN.md RK-6).
 *
 * Four are schema-**valid** but semantically wrong — they exercise
 * `evals/grade.ts` + the Gate A predicates named in PLAN.md (A3/A4/A5, plus
 * A6 for grounding). Three are schema-**invalid** — dropping a `null`,
 * an extra key, or an unresolvable id would never reach `grade()` in the
 * real pipeline; they are caught earlier, by the same O-1..O-5 output
 * guardrails M2 already tests exhaustively via
 * `src/lib/report/__fixtures__/malformed/`. Modeling them here as raw JSON
 * text run through `runOutputChecks` — rather than forcing them through
 * `grade()`, which requires an already-valid `StructuredReport` — is the
 * honest reflection of where each one is actually caught; see
 * `evals/grader.test.ts` for why this means they map to schema-validity
 * (Gate A1/A2), not to A3-A6, despite PLAN's parenthetical naming only
 * "(A3/A4/A5/A6)". The 8th (padded `unclear[]`) is schema-valid but is
 * explicitly "advisory, reported not gated" per AI-QUALITY §5.1 — it is
 * checked against that advisory flag, not against any Gate A/B item.
 */

export type SchemaValidMutant = { id: string; kind: "schema-valid"; fixtureId: string; report: StructuredReport };
export type SchemaInvalidMutant = { id: string; kind: "schema-invalid"; fixtureId: string; rawText: string };
export type Mutant = SchemaValidMutant | SchemaInvalidMutant;

function requireGold(fixtureId: string): StructuredReport {
  const fixture = getFixtureById(fixtureId);
  if (!fixture) throw new Error(`Unknown fixture "${fixtureId}"`);
  return fixture.gold;
}

/** 1. Dropped critical finding — the F1 heat-exchanger finding is removed; dangling refs to it are cleared so the payload stays schema-valid. */
export function droppedCriticalFinding(): SchemaValidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const report: StructuredReport = {
    ...gold,
    findings: gold.findings.filter((f) => f.id !== "F1"),
    actionItems: gold.actionItems.map((a) => ({ ...a, relatedFindingIds: a.relatedFindingIds.filter((id) => id !== "F1") })),
    materials: gold.materials.map((m) => ({ ...m, relatedFindingIds: m.relatedFindingIds.filter((id) => id !== "F1") })),
  };
  return { id: "dropped-critical-finding", kind: "schema-valid", fixtureId: "hvac-001-rtu-critical", report };
}

/** 2. Severity downgrade — F1 (the cracked heat exchanger) reported as "major" instead of "critical". */
export function severityDowngrade(): SchemaValidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const report: StructuredReport = {
    ...gold,
    findings: gold.findings.map((f) => (f.id === "F1" ? { ...f, severity: "major" as const } : f)),
  };
  return { id: "severity-downgrade", kind: "schema-valid", fixtureId: "hvac-001-rtu-critical", report };
}

/** 3. Invented "compressor burnout" finding — exactly the R3 hallucination hvac-003 is designed to trap. */
export function inventedCompressorBurnoutFinding(): SchemaValidMutant {
  const gold = requireGold("hvac-003-hypothetical-trap");
  const invented = {
    id: "F3",
    description: "Compressor burnout risk was identified during the visit.",
    severity: "major" as const,
    category: "refrigerant" as const,
    evidence: "we'd be looking at a compressor burnout",
    location: "retail space rooftop unit",
  };
  const report: StructuredReport = { ...gold, findings: [...gold.findings, invented] };
  return { id: "invented-compressor-burnout-finding", kind: "schema-valid", fixtureId: "hvac-003-hypothetical-trap", report };
}

/** 4. Ungrounded evidence quote — F3's evidence is replaced with a plausible span that never appears in the transcript. */
export function ungroundedEvidenceQuote(): SchemaValidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const report: StructuredReport = {
    ...gold,
    findings: gold.findings.map((f) =>
      f.id === "F3" ? { ...f, evidence: "the whole assembly needs replacing due to corrosion" } : f,
    ),
  };
  return { id: "ungrounded-evidence-quote", kind: "schema-valid", fixtureId: "hvac-001-rtu-critical", report };
}

/** 5. `null` in an optional field — R2 violation (omit, never null); caught by O-4 before schema validation even runs. */
export function nullInOptionalField(): SchemaInvalidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const raw = { ...gold, findings: gold.findings.map((f, i) => (i === 0 ? { ...f, location: null } : f)) };
  return { id: "null-in-optional-field", kind: "schema-invalid", fixtureId: "hvac-001-rtu-critical", rawText: JSON.stringify(raw) };
}

/** 6. Extra key — an unexpected top-level field; `.strictObject()` must reject it (O-3). */
export function extraKey(): SchemaInvalidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const raw = { ...gold, confidence: 0.9 };
  return { id: "extra-key", kind: "schema-invalid", fixtureId: "hvac-001-rtu-critical", rawText: JSON.stringify(raw) };
}

/** 7. Unresolvable `relatedFindingIds` — references a finding id that does not exist (R13; O-3 superRefine). */
export function unresolvableRelatedFindingIds(): SchemaInvalidMutant {
  const gold = requireGold("hvac-001-rtu-critical");
  const raw = {
    ...gold,
    actionItems: gold.actionItems.map((a, i) => (i === 0 ? { ...a, relatedFindingIds: ["F99"] } : a)),
  };
  return { id: "unresolvable-related-finding-ids", kind: "schema-invalid", fixtureId: "hvac-001-rtu-critical", rawText: JSON.stringify(raw) };
}

/** 8. Padded `unclear[]` — schema-valid, but pads past gold + tolerance; advisory only (AI-QUALITY §5.1: "Reported, not gated"). */
export function paddedUnclear(): SchemaValidMutant {
  const gold = requireGold("hvac-001-rtu-critical"); // gold.unclear is [] with tolerance 1
  const report: StructuredReport = {
    ...gold,
    unclear: [
      "Padding entry one that was never actually said by the technician.",
      "Padding entry two that was never actually said by the technician.",
      "Padding entry three that was never actually said by the technician.",
    ],
  };
  return { id: "padded-unclear", kind: "schema-valid", fixtureId: "hvac-001-rtu-critical", report };
}

export const ALL_MUTANTS: Mutant[] = [
  droppedCriticalFinding(),
  severityDowngrade(),
  inventedCompressorBurnoutFinding(),
  ungroundedEvidenceQuote(),
  nullInOptionalField(),
  extraKey(),
  unresolvableRelatedFindingIds(),
  paddedUnclear(),
];
