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
export function EmailDraftPanel({ draft, onClose }: EmailDraftPanelProps) {
  const [to, setTo] = useState("site.contact@example.invalid");
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [copied, setCopied] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, []);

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
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API can be unavailable (older browser, permissions) — the
      // fields remain editable/selectable as a manual fallback.
    }
    setCopied(true);
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close follow-up email panel"
        className="email-panel-backdrop"
        onClick={onClose}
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

        {copied && (
          <p className="email-panel__toast" role="status" aria-live="polite">
            Copied to clipboard.
          </p>
        )}
      </div>
    </>
  );
}
