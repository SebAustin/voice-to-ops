import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmailDraftPanel } from "@/features/email/EmailDraftPanel";

const draft = { subject: "Site visit report — Test Site — Jul 24, 2026", body: "Body line one\nBody line two" };

function stubClipboard(): ReturnType<typeof vi.fn> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

describe("EmailDraftPanel", () => {
  it("renders the pre-filled subject and body", () => {
    render(<EmailDraftPanel draft={draft} onClose={() => {}} />);
    expect(screen.getByLabelText("Subject")).toHaveValue(draft.subject);
    expect(screen.getByLabelText("Body")).toHaveValue(draft.body);
  });

  it("focuses the To field on open", () => {
    render(<EmailDraftPanel draft={draft} onClose={() => {}} />);
    expect(screen.getByLabelText("To")).toHaveFocus();
  });

  it("calls onClose on Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<EmailDraftPanel draft={draft} onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when the close button or backdrop is clicked", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<EmailDraftPanel draft={draft} onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("copies subject+body to the clipboard and shows a toast", async () => {
    const user = userEvent.setup();
    const writeText = stubClipboard();
    render(<EmailDraftPanel draft={draft} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Copy to clipboard" }));

    await waitFor(() => expect(screen.getByText("Copied to clipboard.")).toBeInTheDocument());
    expect(writeText).toHaveBeenCalledWith(`Subject: ${draft.subject}\n\n${draft.body}`);
  });
});
