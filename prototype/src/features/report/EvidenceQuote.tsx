"use client";

import { useState } from "react";

const TRUNCATE_AT = 200;

/**
 * UX-SPEC §7 — the grounding proof, a headline feature never hidden behind
 * a toggle by default. Only quotes over 200 chars get a "show full quote"
 * disclosure (the schema caps `evidence` at 200, so this is a defensive
 * affordance for warning-state/raw content, not the common case).
 */
export function EvidenceQuote({ evidence }: { evidence: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = evidence.length > TRUNCATE_AT;
  const shown = isLong && !expanded ? `${evidence.slice(0, TRUNCATE_AT)}…` : evidence;

  return (
    <p className="evidence-quote">
      <span>&#10077;{shown}&#10078;</span>
      {isLong && (
        <button type="button" className="evidence-quote__toggle" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show less" : "Show full quote"}
        </button>
      )}
    </p>
  );
}
