/**
 * UX-SPEC §7 — mono font signals "verbatim," distinguishing it from the
 * structured prose report. Native `<details>/<summary>` (§6 — never a
 * click-only div), open by default on the desktop-first demo path (NG-4
 * exempts the prototype from the full responsive collapse behavior).
 */
export function TranscriptPanel({ transcript }: { transcript: string }) {
  return (
    <details className="transcript-panel" open>
      <summary className="transcript-panel__summary">Transcript</summary>
      <pre className="transcript-panel__text">{transcript}</pre>
    </details>
  );
}
