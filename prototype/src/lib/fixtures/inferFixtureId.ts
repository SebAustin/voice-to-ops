const DEFAULT_FIXTURE_ID = "hvac-001-rtu-critical";

const FIXTURE_ID_BY_DIGIT: Record<string, string> = {
  "1": "hvac-001-rtu-critical",
  "2": "hvac-002-routine-pm",
  "3": "hvac-003-hypothetical-trap",
  "4": "hvac-004-messy-lowinfo",
};

/**
 * RM-8 (reviews/2026-07-26-full-review.md) — the single source of truth for
 * the mock-mode filename convention ("a digit in the filename picks the
 * matching fixture"). Previously duplicated independently in
 * `mockTranscriber.ts` (server) and `useCapturePipeline.ts` (client), which
 * could silently drift out of sync. Both now import this instead.
 */
export function inferFixtureIdFromFilename(filename: string): string {
  const match = filename.match(/00([1-4])/);
  return (match && FIXTURE_ID_BY_DIGIT[match[1]]) || DEFAULT_FIXTURE_ID;
}
