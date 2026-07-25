import type { PipelineStep } from "@/features/capture/useCapturePipeline";

type StepStatus = "pending" | "active" | "done" | "error";

const STEP_LABELS = ["Upload", "Transcribing", "Structuring", "Ready"] as const;

const MICROCOPY: Record<PipelineStep, string> = {
  idle: "",
  uploading: "Uploading audio…",
  transcribing: "Transcribing with Speechmatics…",
  structuring: "Structuring report with Featherless…",
  ready: "Report ready.",
  "error-transcribe": "Transcription failed.",
  "error-structure": "The structured report didn't come back in the expected format.",
};

function statusesFor(step: PipelineStep): StepStatus[] {
  switch (step) {
    case "idle":
      return ["pending", "pending", "pending", "pending"];
    case "uploading":
      return ["active", "pending", "pending", "pending"];
    case "transcribing":
      return ["done", "active", "pending", "pending"];
    case "error-transcribe":
      return ["done", "error", "pending", "pending"];
    case "structuring":
      return ["done", "done", "active", "pending"];
    case "error-structure":
      return ["done", "done", "error", "pending"];
    case "ready":
      return ["done", "done", "done", "done"];
    default:
      return ["pending", "pending", "pending", "pending"];
  }
}

const STATUS_GLYPH: Record<StepStatus, string> = { pending: "○", active: "◐", done: "✓", error: "✕" };

/**
 * UX-SPEC §5.2/§7 — the demo's centerpiece. `role="status" aria-live="polite"`
 * carries the microcopy line for screen readers in place of the visual
 * stepper; an error upgrades urgency via a separate `role="alert"` panel
 * rendered by the caller, not this component.
 */
export function PipelineStepper({ step }: { step: PipelineStep }) {
  const statuses = statusesFor(step);

  return (
    <div className="pipeline-stepper">
      <ol className="pipeline-stepper__list">
        {STEP_LABELS.map((label, i) => {
          const status = statuses[i];
          return (
            <li key={label} className={`pipeline-stepper__step pipeline-stepper__step--${status}`}>
              <span aria-hidden="true">{STATUS_GLYPH[status]}</span>{" "}
              <span aria-label={`${label}, ${status === "active" ? "in progress" : status}`}>{label}</span>
            </li>
          );
        })}
      </ol>
      <p className="pipeline-stepper__microcopy" role="status" aria-live="polite" aria-atomic="true">
        {MICROCOPY[step]}
      </p>
    </div>
  );
}
