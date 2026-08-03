/**
 * Structured JSON logging (PLAN.md §11) — one line per event to stdout. No
 * hosted APM, no tracing backend: this is sized for a prototype. Mock
 * adapters prefix their console line with `[MOCK]` (DEPLOYMENT-CONTEXT.md
 * §1.3) so it is obvious on screen that nothing left the machine.
 */

export type LogEvent =
  | "pipeline.transcribe.start"
  | "pipeline.transcribe.ok"
  | "pipeline.transcribe.resume"
  | "pipeline.transcribe.err"
  | "pipeline.structure.start"
  | "pipeline.structure.ok"
  | "pipeline.structure.retry"
  | "pipeline.structure.err"
  | "guardrail.hit"
  | "grounding.warn"
  | "pii.redacted"
  | "duewindow.corrected"
  | "budget.remaining"
  | "budget.exhausted"
  | "speechmatics.job.submitted"
  | "speechmatics.job.polled"
  | "speechmatics.job.abandoned";

export interface LogFields {
  requestId?: string;
  mode?: "mock" | "live";
  model?: string;
  ms?: number;
  [key: string]: unknown;
}

export function logEvent(event: LogEvent, fields: LogFields = {}): void {
  const line = { ts: new Date().toISOString(), event, ...fields };
  console.log(JSON.stringify(line));
}

let requestCounter = 0;

/** A short, process-local id so a UI error can trace to its log line (PLAN.md §11). */
export function newRequestId(): string {
  requestCounter += 1;
  return `req_${Date.now().toString(36)}_${requestCounter}`;
}
