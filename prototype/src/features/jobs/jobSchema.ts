import { z } from "zod";
import { structuredReportSchema } from "@/lib/report/schema";

/**
 * SECURITY.md L-3 — the localStorage mirror (`jobStore.ts`) is same-origin
 * data, not a network boundary, but it is still an untrusted-on-read store:
 * a same-origin script (or a hand-edited devtools value) can write anything
 * under `JOB_STORE_STORAGE_KEY`. `JSON.parse` + an unchecked cast let a
 * well-formed-but-wrong-shaped entry flow straight into render. This schema
 * re-validates every entry on rehydrate, reusing the single authoritative
 * `structuredReportSchema` (design/AI-QUALITY.md §1.2/§1.7) for the nested
 * report rather than re-describing its shape here.
 */

const WARNING_CODES = ["grounding_evidence", "grounding_description", "pii_redacted", "duewindow_corrected"] as const;

const warningSchema = z.strictObject({
  code: z.enum(WARNING_CODES),
  message: z.string(),
  findingId: z.string().optional(),
  actionItemId: z.string().optional(),
});

export const jobSchema = z.strictObject({
  id: z.string().min(1),
  jobNumber: z.string().min(1),
  title: z.string().min(1),
  context: z.string(),
  visitDate: z.string(),
  transcript: z.string(),
  report: structuredReportSchema,
  warnings: z.array(warningSchema),
  doneActionItemIds: z.array(z.string()),
  createdAt: z.string(),
});
