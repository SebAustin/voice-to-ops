import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { getFixtureById } from "@/lib/fixtures";
import { ReportView } from "@/features/report/ReportView";

describe("ReportView", () => {
  it("hvac-001 — shows 5 findings, category chips, and evidence quotes", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );

    expect(screen.getByText("Findings (5)")).toBeInTheDocument();
    expect(screen.getByText("Critical", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("safety")).toBeInTheDocument();
    // The evidence span is also a verbatim substring of the transcript panel,
    // so it legitimately appears twice on screen — assert at least once.
    expect(screen.getAllByText(/There's a crack in the heat/).length).toBeGreaterThan(0);
    expect(screen.getByText("+2 more, minor severity")).toBeInTheDocument();
  });

  it("hvac-004 — zero findings, three unclear entries, no blank screen", () => {
    const fixture = getFixtureById("hvac-004-messy-lowinfo")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );

    expect(screen.getByText("Findings (0)")).toBeInTheDocument();
    expect(screen.getByText("No findings recorded on this visit.")).toBeInTheDocument();
    expect(screen.getByText("Not determined on this visit (3)")).toBeInTheDocument();
    expect(fixture.gold.unclear).toHaveLength(3);
    for (const entry of fixture.gold.unclear) {
      expect(screen.getByText(entry)).toBeInTheDocument();
    }
  });

  it("hvac-001 — Nothing outstanding renders for an empty unclear[]", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.getByText("Nothing outstanding.")).toBeInTheDocument();
  });

  it("toggling an action item calls onToggleActionItem with its id", async () => {
    const fixture = getFixtureById("hvac-002-routine-pm")!;
    const onToggle = vi.fn();
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={onToggle}
      />,
    );
    const checkbox = screen.getByRole("checkbox");
    checkbox.click();
    expect(onToggle).toHaveBeenCalledWith(fixture.gold.actionItems[0].id);
  });

  it("UX-SPEC §5.3b — a grounding_evidence warning shows the per-finding 'Unverified quote' badge", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    const findingId = fixture.gold.findings[0].id;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        warnings={[{ code: "grounding_evidence", message: "Evidence not found in transcript.", findingId }]}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.getByText("Unverified quote")).toBeInTheDocument();
  });

  it("UX-SPEC §5.3b — a grounding_description warning shows the report-level banner", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        warnings={[{ code: "grounding_description", message: "Summary could not be grounded." }]}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.getByText("Some findings could not be matched to the transcript.")).toBeInTheDocument();
  });

  it("no warnings — neither the banner nor the 'Unverified quote' badge renders", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.queryByText("Unverified quote")).not.toBeInTheDocument();
    expect(screen.queryByText("Some findings could not be matched to the transcript.")).not.toBeInTheDocument();
  });

  it("XH-1 — section headings render as <h3> by default, and as <h2> when headingLevel={2}", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    const { unmount } = render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Summary" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Summary" })).not.toBeInTheDocument();
    unmount();

    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[]}
        onToggleActionItem={() => {}}
        headingLevel={2}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Summary" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3, name: "Summary" })).not.toBeInTheDocument();
    // UnclearPanel's own heading follows the same prop.
    expect(screen.getByRole("heading", { level: 2, name: /Not determined on this visit/ })).toBeInTheDocument();
  });

  it("action items header reflects done count", () => {
    const fixture = getFixtureById("hvac-001-rtu-critical")!;
    render(
      <ReportView
        report={fixture.gold}
        transcript={fixture.transcript}
        doneActionItemIds={[fixture.gold.actionItems[0].id]}
        onToggleActionItem={() => {}}
      />,
    );
    expect(screen.getByText("Action items (5 open · 1 done)")).toBeInTheDocument();
  });
});
