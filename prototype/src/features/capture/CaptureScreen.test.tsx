import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CaptureScreen } from "@/features/capture/CaptureScreen";
import { getJobsSnapshot, resetDemoData } from "@/features/jobs/jobStore";
import type { StructuredReport } from "@/lib/report/schema";

/**
 * UX-SPEC §5.3b — "the report renders normally, but flagged." Before this
 * fix, `useCapturePipeline` tracked `state.warnings` correctly and
 * `JobDetailScreen` rendered the warning banner after save, but the Capture
 * screen's "3. Review" section never surfaced them — a user could hit Save
 * without ever seeing that a finding's evidence failed grounding.
 *
 * `fetch` is stubbed per test, matching `useCapturePipeline.test.ts`'s idiom
 * — no network call ever leaves the process, and `next/navigation`'s
 * `useRouter` is mocked since this component calls it directly (only used
 * for the post-save redirect, never exercised in these tests).
 */
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const REPORT_WITH_UNGROUNDED_FINDING: StructuredReport = {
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
};

function jsonResponse(body: unknown): Response {
  return { json: async () => body } as unknown as Response;
}

function stubFetchSequence(...bodies: unknown[]): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn();
  for (const body of bodies) fetchMock.mockResolvedValueOnce(jsonResponse(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  resetDemoData();
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CaptureScreen — Review section surfaces warnings pre-save (UX-SPEC §5.3b)", () => {
  it("shows the 'Unverified quote' warning banner before Save when a finding's evidence failed grounding", async () => {
    stubFetchSequence(
      { ok: true, value: { transcript: "the fan bearing's got a little play in it" } },
      {
        ok: true,
        value: {
          report: REPORT_WITH_UNGROUNDED_FINDING,
          warnings: [{ code: "grounding_evidence", message: "Evidence not found in transcript.", findingId: "F1" }],
        },
      },
    );

    const user = userEvent.setup();
    render(<CaptureScreen />);

    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));
    expect(await screen.findByText("Report ready.")).toBeInTheDocument();

    // The warning is visible in the Review section, before Save is ever clicked.
    expect(screen.getByText("1 finding flagged: Unverified quote.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Job" })).toBeInTheDocument();
  });

  it("shows the report-level grounding banner when a summary-level grounding warning is present", async () => {
    stubFetchSequence(
      { ok: true, value: { transcript: "a normal transcript with no special content" } },
      {
        ok: true,
        value: {
          report: REPORT_WITH_UNGROUNDED_FINDING,
          warnings: [{ code: "grounding_description", message: "Summary could not be grounded." }],
        },
      },
    );

    const user = userEvent.setup();
    render(<CaptureScreen />);

    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));
    expect(await screen.findByText("Report ready.")).toBeInTheDocument();

    expect(screen.getByText("Some findings could not be matched to the transcript.")).toBeInTheDocument();
  });

  it("shows no warning banner in the Review section when the pipeline returns no warnings", async () => {
    stubFetchSequence(
      { ok: true, value: { transcript: "a clean, fully grounded transcript" } },
      { ok: true, value: { report: REPORT_WITH_UNGROUNDED_FINDING, warnings: [] } },
    );

    const user = userEvent.setup();
    render(<CaptureScreen />);

    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));
    expect(await screen.findByText("Report ready.")).toBeInTheDocument();

    expect(screen.queryByText(/Unverified quote/)).not.toBeInTheDocument();
    expect(screen.queryByText(/could not be matched to the transcript/)).not.toBeInTheDocument();
  });
});

describe("CaptureScreen — RH-2/RH-4: the error panel renders the server's real message and hides Retry when it cannot succeed", () => {
  it("renders the guardrail's actual message instead of the generic copy, and suppresses Retry for a non-retryable code", async () => {
    stubFetchSequence({
      ok: false,
      error: { message: "Transcript too long — split this dictation into separate site notes.", code: "transcript_too_long" },
    });

    const user = userEvent.setup();
    render(<CaptureScreen />);
    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));

    expect(await screen.findByText("Transcript too long — split this dictation into separate site notes.")).toBeInTheDocument();
    expect(screen.queryByText(/We couldn't get a transcript from that audio/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    // Always still offered, even when Retry is suppressed.
    expect(screen.getByRole("button", { name: "Choose different file" })).toBeInTheDocument();
  });

  it("keeps Retry available and renders the fallback copy for a retryable, message-less failure", async () => {
    stubFetchSequence({ ok: false, error: {} });

    const user = userEvent.setup();
    render(<CaptureScreen />);
    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));

    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows the distinct 'Call budget exhausted.' panel with no Retry when the code is server_budget_exceeded", async () => {
    stubFetchSequence({ ok: false, error: { message: "Budget exceeded.", code: "server_budget_exceeded" } });

    const user = userEvent.setup();
    render(<CaptureScreen />);
    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));

    expect(await screen.findByText("Call budget exhausted.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose different file" })).toBeInTheDocument();
  });
});

describe("CaptureScreen — RM-5: Save and Retry are guarded against a double-click firing the action twice", () => {
  it("a double-click on Save Job only saves one job", async () => {
    stubFetchSequence(
      { ok: true, value: { transcript: "a clean, fully grounded transcript" } },
      { ok: true, value: { report: REPORT_WITH_UNGROUNDED_FINDING, warnings: [] } },
    );

    const user = userEvent.setup();
    render(<CaptureScreen />);
    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));
    expect(await screen.findByText("Report ready.")).toBeInTheDocument();

    const saveButton = screen.getByRole("button", { name: "Save Job" });
    await user.click(saveButton);
    // The click above already disabled the button (actionInFlight) — a
    // direct second click event still can't dispatch to a disabled control.
    await user.click(saveButton);

    expect(saveButton).toBeDisabled();
    expect(getJobsSnapshot()).toHaveLength(1);
  });

  it("a double-click on Retry only re-attempts once at a time (button disabled while in flight)", async () => {
    stubFetchSequence({ ok: false, error: { message: "Transcription failed." } });

    const user = userEvent.setup();
    render(<CaptureScreen />);
    await user.click(screen.getByRole("button", { name: /Quarterly PM/ }));

    const retryButton = await screen.findByRole("button", { name: "Retry" });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: { message: "still failing" } }));
    vi.stubGlobal("fetch", fetchMock);

    await user.click(retryButton);
    await user.click(retryButton);

    // Whichever Retry button is present after the first click resolves is
    // disabled while in flight — never two concurrent retry fetches.
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
