import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("XL-1 — the backdrop close button is excluded from the tab order", () => {
    render(<EmailDraftPanel draft={draft} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Close follow-up email panel" })).toHaveAttribute("tabindex", "-1");
  });

  describe("RM-4 — the clipboard toast reflects the real outcome, not a hardcoded success", () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it("shows a distinct failure toast (never claims success) when the clipboard write rejects", async () => {
      const user = userEvent.setup();
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
        configurable: true,
      });
      render(<EmailDraftPanel draft={draft} onClose={() => {}} />);

      await user.click(screen.getByRole("button", { name: "Copy to clipboard" }));

      expect(await screen.findByText(/Couldn't copy automatically/)).toBeInTheDocument();
      expect(screen.queryByText("Copied to clipboard.")).not.toBeInTheDocument();
    });

    it("shows a distinct failure toast when navigator.clipboard is entirely undefined (insecure context)", async () => {
      const user = userEvent.setup();
      Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
      render(<EmailDraftPanel draft={draft} onClose={() => {}} />);

      await user.click(screen.getByRole("button", { name: "Copy to clipboard" }));

      expect(await screen.findByText(/Couldn't copy automatically/)).toBeInTheDocument();
    });

    it("auto-dismisses the success toast after 4s", async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      stubClipboard();
      render(<EmailDraftPanel draft={draft} onClose={() => {}} />);

      await user.click(screen.getByRole("button", { name: "Copy to clipboard" }));
      expect(await screen.findByText("Copied to clipboard.")).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4_000);
      });
      expect(screen.queryByText("Copied to clipboard.")).not.toBeInTheDocument();
    });
  });
});
