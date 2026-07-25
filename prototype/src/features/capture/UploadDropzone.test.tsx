import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UploadDropzone } from "@/features/capture/UploadDropzone";

/**
 * UX-SPEC §2a / PLAN.md §9 — the guaranteed capture path on every platform:
 * a real `<input type="file">`, keyboard-reachable via its `<label>`, never
 * disabled by feature detection. MIME/extension rejection itself is
 * enforced server-side by `/api/transcribe` (PLAN.md §10) — this component's
 * job is to hand the real `File` object up untouched and to expose an
 * `accept` allowlist that steers the OS file picker; these tests assert
 * both, plus that a rejected/mismatched file still reaches the caller
 * unfiltered so the server boundary remains the single source of truth.
 */

describe("UploadDropzone — file selection", () => {
  it("calls onFileSelected with the chosen File when a file is picked", async () => {
    const user = userEvent.setup();
    const onFileSelected = vi.fn();
    render(<UploadDropzone onFileSelected={onFileSelected} />);

    const file = new File(["audio-bytes"], "clip-001.wav", { type: "audio/wav" });
    const input = screen.getByLabelText("Upload audio file", { exact: false }) as HTMLInputElement;
    await user.upload(input, file);

    expect(onFileSelected).toHaveBeenCalledTimes(1);
    expect(onFileSelected).toHaveBeenCalledWith(file);
  });

  it("does not call onFileSelected when the input change event carries no file", () => {
    const onFileSelected = vi.fn();
    render(<UploadDropzone onFileSelected={onFileSelected} />);
    const input = document.getElementById("capture-file-input") as HTMLInputElement;

    input.dispatchEvent(new Event("change", { bubbles: true }));

    expect(onFileSelected).not.toHaveBeenCalled();
  });

  it("advertises the .m4a .wav .mp3 hint copy", () => {
    render(<UploadDropzone onFileSelected={() => {}} />);
    expect(screen.getByText("Drop a file or click to browse. .m4a .wav .mp3")).toBeInTheDocument();
  });
});

describe("UploadDropzone — keyboard accessibility", () => {
  it("associates the visible label with the file input via htmlFor/id", () => {
    render(<UploadDropzone onFileSelected={() => {}} />);
    const input = screen.getByLabelText("Upload audio file", { exact: false });
    expect(input).toHaveAttribute("id", "capture-file-input");
    expect(input.tagName).toBe("INPUT");
  });

  it("is reachable and activatable via keyboard (Tab to label, Enter opens the OS picker)", async () => {
    const user = userEvent.setup();
    render(<UploadDropzone onFileSelected={() => {}} />);

    await user.tab();
    // The label wraps a real <input type=file>; the input itself receives
    // focus when tabbing to it, which is what makes Enter/Space open the
    // native file picker without any custom key handling.
    const input = screen.getByLabelText("Upload audio file", { exact: false });
    expect(input).toHaveFocus();
  });

  it("disabled state removes the input from the tab order via the disabled attribute", () => {
    render(<UploadDropzone onFileSelected={() => {}} disabled />);
    const input = screen.getByLabelText("Upload audio file", { exact: false });
    expect(input).toBeDisabled();
  });

  it("enabled by default when disabled is not passed", () => {
    render(<UploadDropzone onFileSelected={() => {}} />);
    const input = screen.getByLabelText("Upload audio file", { exact: false });
    expect(input).not.toBeDisabled();
  });
});

describe("UploadDropzone — MIME rejection surface", () => {
  it("the accept attribute allowlists audio MIME types plus the named extensions", () => {
    render(<UploadDropzone onFileSelected={() => {}} />);
    const input = screen.getByLabelText("Upload audio file", { exact: false });
    expect(input).toHaveAttribute("accept", "audio/*,.m4a,.wav,.mp3");
  });

  /**
   * The component itself does not reject a mismatched MIME type client-side
   * — PLAN.md §10 places that enforcement at the `/api/transcribe` boundary
   * so there is exactly one place a rejection can be silently bypassed.
   * This test locks in that division: a file with a disallowed type still
   * surfaces to the caller, which is what lets the caller's own
   * error-transcribe panel (surfaced by the server's 400) be exercised by
   * an actual round trip rather than a client-side guess.
   */
  it("still surfaces a disallowed-type file to the caller — rejection is the server's job, not this component's", () => {
    const onFileSelected = vi.fn();
    render(<UploadDropzone onFileSelected={onFileSelected} />);

    // `userEvent.upload` itself enforces the `accept` allowlist client-side
    // before ever touching the component, which would test user-event's
    // browser simulation rather than this component's own logic. Firing the
    // change event directly proves the *component* has no MIME gate of its
    // own — exactly the division of responsibility this test documents.
    const file = new File(["not audio"], "notes.txt", { type: "text/plain" });
    const input = screen.getByLabelText("Upload audio file", { exact: false }) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    expect(onFileSelected).toHaveBeenCalledWith(file);
  });
});
