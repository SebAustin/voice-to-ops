import { z } from "zod";

import missingKey from "./missing-key.json";
import badEnum from "./bad-enum.json";
import nullValue from "./null-value.json";
import extraKey from "./extra-key.json";
import unresolvableId from "./unresolvable-id.json";
import fenced from "./fenced.json";
import proseWrapped from "./prose-wrapped.json";
import truncated from "./truncated.json";

/**
 * Deliberately-invalid (or wrapped-but-recoverable) raw model payloads, kept
 * outside `fixtures/` so `fixtures.test.ts`'s hygiene assertions never see
 * them (PLAN.md §4.3). Each entry names the guardrail stage the pipeline is
 * expected to stop at (`expectedStage`) or `null` if the pipeline should
 * recover a valid report (`expectOk: true`) despite the wrapping.
 */
const malformedFixtureSchema = z.object({
  id: z.string(),
  description: z.string(),
  finishReason: z.enum(["stop", "length"]),
  expectedStage: z.enum(["O-11", "O-1", "O-2", "O-3", "O-4", "O-5"]).nullable(),
  expectOk: z.boolean(),
  rawText: z.string(),
});

export type MalformedFixture = z.infer<typeof malformedFixtureSchema>;

const RAW = [missingKey, badEnum, nullValue, extraKey, unresolvableId, fenced, proseWrapped, truncated];

export const MALFORMED_FIXTURES: MalformedFixture[] = RAW.map((raw) => malformedFixtureSchema.parse(raw));

export function getMalformedFixtureById(id: string): MalformedFixture | undefined {
  return MALFORMED_FIXTURES.find((f) => f.id === id);
}
