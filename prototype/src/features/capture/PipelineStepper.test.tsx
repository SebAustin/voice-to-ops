import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PipelineStepper } from "@/features/capture/PipelineStepper";
import type { PipelineStep } from "@/features/capture/useCapturePipeline";

/**
 * PLAN.md §8 M3 — "PipelineStepper with its four x four states and
 * `aria-live` region"; PLAN.md §9 names the stepper as the demo centerpiece.
 * UX-SPEC §5.2/§5.3 define the four step labels and the two distinct error
 * states this component must escalate.
 */

const STEP_LABELS = ["Upload", "Transcribing", "Structuring", "Ready"] as const;

describe("PipelineStepper — step rendering", () => {
  it("renders all four step labels regardless of current step", () => {
    render(<PipelineStepper step="idle" />);
    for (const label of STEP_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("idle — every step pending, no microcopy", () => {
    render(<PipelineStepper step="idle" />);
    expect(screen.getByText("Upload", { exact: false })).toBeInTheDocument();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("");
  });

  it("uploading — first step active, rest pending", () => {
    render(<PipelineStepper step="uploading" />);
    expect(screen.getByLabelText("Upload, in progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Transcribing, pending")).toBeInTheDocument();
    expect(screen.getByLabelText("Structuring, pending")).toBeInTheDocument();
    expect(screen.getByLabelText("Ready, pending")).toBeInTheDocument();
  });

  it("transcribing — upload done, transcribing active", () => {
    render(<PipelineStepper step="transcribing" />);
    expect(screen.getByLabelText("Upload, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Transcribing, in progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Structuring, pending")).toBeInTheDocument();
  });

  it("structuring — upload and transcribing done, structuring active", () => {
    render(<PipelineStepper step="structuring" />);
    expect(screen.getByLabelText("Upload, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Transcribing, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Structuring, in progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Ready, pending")).toBeInTheDocument();
  });

  it("ready — all four steps done", () => {
    render(<PipelineStepper step="ready" />);
    for (const label of STEP_LABELS) {
      expect(screen.getByLabelText(`${label}, done`)).toBeInTheDocument();
    }
  });
});

describe("PipelineStepper — per-step microcopy (aria-live region)", () => {
  const cases: Array<[PipelineStep, string]> = [
    ["uploading", "Uploading audio…"],
    ["transcribing", "Transcribing with Speechmatics…"],
    ["structuring", "Structuring report with Featherless…"],
    ["ready", "Report ready."],
    ["error-transcribe", "Transcription failed."],
    ["error-structure", "The structured report didn't come back in the expected format."],
  ];

  it.each(cases)("step %s shows the matching microcopy in the aria-live region", (step, expectedText) => {
    render(<PipelineStepper step={step} />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(expectedText);
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
  });
});

describe("PipelineStepper — error escalation", () => {
  it("error-transcribe marks the transcribing step as error, later steps stay pending", () => {
    render(<PipelineStepper step="error-transcribe" />);
    expect(screen.getByLabelText("Upload, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Transcribing, error")).toBeInTheDocument();
    expect(screen.getByLabelText("Structuring, pending")).toBeInTheDocument();
    expect(screen.getByLabelText("Ready, pending")).toBeInTheDocument();
  });

  it("error-structure marks the structuring step as error, ready stays pending", () => {
    render(<PipelineStepper step="error-structure" />);
    expect(screen.getByLabelText("Upload, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Transcribing, done")).toBeInTheDocument();
    expect(screen.getByLabelText("Structuring, error")).toBeInTheDocument();
    expect(screen.getByLabelText("Ready, pending")).toBeInTheDocument();
  });

  /**
   * The stepper itself renders `role="status"` (a polite live region) for
   * its own microcopy — the escalation to `role="alert"` on error is the
   * *caller's* job (`CaptureScreen`'s error panels), per the component's own
   * doc comment. This test locks in that division of responsibility so a
   * future edit can't quietly drop the escalation from the caller without a
   * test noticing the stepper doesn't secretly assume it's already covered.
   */
  it("does not itself render a role=alert — that escalation belongs to the caller's error panel", () => {
    render(<PipelineStepper step="error-structure" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
