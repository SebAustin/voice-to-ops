import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CaptureScreen } from "@/features/capture/CaptureScreen";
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
