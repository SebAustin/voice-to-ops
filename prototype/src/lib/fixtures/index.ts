import { z } from "zod";
import { structuredReportSchema } from "@/lib/report/schema";

import hvac001 from "../../../fixtures/hvac-001-rtu-critical.json";
import hvac002 from "../../../fixtures/hvac-002-routine-pm.json";
import hvac003 from "../../../fixtures/hvac-003-hypothetical-trap.json";
import hvac004 from "../../../fixtures/hvac-004-messy-lowinfo.json";

/** The grader-configuration shape (design/AI-QUALITY.md §3/§5.1), fully typed
 * for the M4 eval harness (`evals/grade.ts`). */
const checksSchema = z.object({
  findingsCount: z.number().int(),
  actionItemsCount: z.number().int(),
  materialsCount: z.number().int(),
  unclearCountTolerance: z.number().int(),
  requiredSeverities: z.object({
    critical: z.number().int(),
    major: z.number().int(),
    minor: z.number().int(),
  }),
  summaryMustMention: z.array(z.array(z.string())),
  summaryMustNotMention: z.array(z.string()),
  forbiddenFindingKeywords: z.array(z.string()),
  blocking: z.boolean().optional(),
});

export type FixtureChecks = z.infer<typeof checksSchema>;

const fixtureFileSchema = z.object({
  id: z.string(),
  label: z.string(),
  purpose: z.string(),
  transcript: z.string(),
  gold: structuredReportSchema,
  checks: checksSchema,
});

export type Fixture = z.infer<typeof fixtureFileSchema>;

const RAW_FIXTURES = [hvac001, hvac002, hvac003, hvac004];

/** Parsed once at import time — a malformed fixture file is a build-time bug, not a runtime one. */
export const FIXTURES: Fixture[] = RAW_FIXTURES.map((raw) => fixtureFileSchema.parse(raw));

export function getFixtureById(id: string): Fixture | undefined {
  return FIXTURES.find((f) => f.id === id);
}

export function listFixtureIds(): string[] {
  return FIXTURES.map((f) => f.id);
}
