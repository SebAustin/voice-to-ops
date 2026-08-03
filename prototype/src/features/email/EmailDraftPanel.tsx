"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import "@/features/email/email.css";
import type { EmailDraft } from "@/lib/report/emailTemplate";

interface EmailDraftPanelProps {
  draft: EmailDraft;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = "input, textarea, button, [tabindex]:not([tabindex='-1'])";

/**
 * UX-SPEC §3 Screen 4 — slide-over (desktop) / bottom sheet (mobile).
 * Focus moves to the first field on open; `Esc` and `close` both call
 * `onClose`, and the caller is responsible for returning focus to the
 * button that opened the panel (it holds that ref, this component does
 * not).
 */
/** RM-4 — `copied` was a single boolean set unconditionally to `true`
 * regardless of whether `navigator.clipboard.writeText` actually succeeded
 * (it can reject, or be entirely absent in an insecure context), so a
 * failed copy still showed "Copied to clipboard." — a toast that lies. A
 * three-state value lets success and failure render distinct, honest
 * copy, and "idle" is also what auto-dismiss (below) returns to. */
type CopyState = "idle" | "copied" | "failed";
const COPY_TOAST_AUTO_DISMISS_MS = 4_000;

export function EmailDraftPanel({ draft, onClose }: EmailDraftPanelProps) {
  const [to, setTo] = useState("site.contact@example.invalid");
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const panelRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, []);

  /** RM-4 — the toast never reset on its own before this; it stayed
   * "Copied to clipboard." forever after the first successful copy, which
   * would also mask a *later* failed copy attempt if the state were ever
   * reused naively. Auto-dismiss both matches the "Job saved." toast
   * pattern elsewhere (`JobDetailScreen.tsx`) and guarantees a fresh
   * attempt always starts from a clean, honest state. */
  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), COPY_TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleCopy() {
    const text = `Subject: ${subject}\n\n${body}`;
    try {
      // `navigator.clipboard` can be entirely undefined in an insecure
      // context — calling `.writeText` on it throws synchronously, still
      // caught here (RM-4: previously reported as success either way).
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch {
      // Clipboard API can be unavailable (older browser, permissions,
      // insecure context) — the fields remain editable/selectable as a
      // manual fallback, and the toast now says so instead of lying.
      setCopyState("failed");
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close follow-up email panel"
        className="email-panel-backdrop"
        onClick={onClose}
        // XL-1 — Esc and the in-panel ✕ button both already close the
        // panel; this backdrop button is a redundant click-outside
        // affordance, not a keyboard-reachable control, so excluding it
        // from the tab order is intentional rather than an oversight.
        tabIndex={-1}
      />
      <div ref={panelRef} className="email-panel" role="dialog" aria-modal="true" aria-labelledby="email-panel-title">
        <div className="email-panel__header">
          <h2 id="email-panel-title" className="email-panel__title">
            Follow-up email
          </h2>
          <button type="button" className="email-panel__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="email-panel__field">
          <label htmlFor="email-to">To</label>
          <input ref={firstFieldRef} id="email-to" type="text" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>

        <div className="email-panel__field">
          <label htmlFor="email-subject">Subject</label>
          <input id="email-subject" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        <div className="email-panel__field">
          <label htmlFor="email-body">Body</label>
          <textarea id="email-body" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>

        <Button variant="primary" onClick={handleCopy}>
          Copy to clipboard
        </Button>

        {copyState === "copied" && (
          <p className="email-panel__toast" role="status" aria-live="polite">
            Copied to clipboard.
          </p>
        )}
        {copyState === "failed" && (
          <p className="email-panel__toast email-panel__toast--error" role="alert">
            Couldn&apos;t copy automatically — select the text above and copy manually.
          </p>
        )}
      </div>
    </>
  );
}
