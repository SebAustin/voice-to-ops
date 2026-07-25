import type { StructuredReport } from "@/lib/report/schema";
import type { Warning } from "@/lib/providers/types";

/**
 * A saved job (PLAN.md §4.5 — in-memory + localStorage mirror). Client-only
 * state; there is no server-side persistence (NG-2).
 */
export interface Job {
  id: string;
  jobNumber: string;
  title: string;
  context: string;
  visitDate: string;
  transcript: string;
  report: StructuredReport;
  warnings: Warning[];
  /** Action item ids the user has ticked done — local state only (UX-SPEC §2b). */
  doneActionItemIds: string[];
  createdAt: string;
}

export const JOB_STORE_STORAGE_KEY = "voice-to-ops:jobs:v1";
