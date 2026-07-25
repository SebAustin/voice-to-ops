import type { Severity } from "@/lib/report/schema";

const SEVERITY_GLYPH: Record<Severity, string> = { critical: "▲", major: "▲", minor: "●" };
const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", major: "Major", minor: "Minor" };

/**
 * UX-SPEC §7 — exactly three variants, one per enum value. Always icon +
 * word, never a bare color dot: severity is never distinguishable by color
 * alone (§6). Critical and major share the ▲ glyph deliberately — color and
 * the word both still differ.
 */
export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`severity-badge severity-badge--${severity}`}>
      <span aria-hidden="true">{SEVERITY_GLYPH[severity]}</span> {SEVERITY_LABEL[severity]}
    </span>
  );
}
