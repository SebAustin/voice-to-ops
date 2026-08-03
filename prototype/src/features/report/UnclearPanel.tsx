interface UnclearPanelProps {
  unclear: string[];
  /** XH-1 — see `ReportView`'s prop of the same name; must match the level
   * `ReportView` passes so this section's heading continues the same
   * outline as its siblings (Summary/Findings/...), never skipping a level. */
  headingLevel?: 2 | 3;
}

/**
 * UX-SPEC §7 — always present on a report, even when `unclear[]` is empty:
 * its presence is what tells a reader the model was *asked* to admit
 * ignorance. On a low-information report (fixture hvac-004) this section
 * carries the entire screen.
 */
export function UnclearPanel({ unclear, headingLevel = 3 }: UnclearPanelProps) {
  const HeadingTag = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className="unclear-panel" aria-labelledby="unclear-panel-heading">
      <HeadingTag id="unclear-panel-heading" className="unclear-panel__heading">
        Not determined on this visit{unclear.length > 0 ? ` (${unclear.length})` : ""}
      </HeadingTag>
      {unclear.length === 0 ? (
        <p className="unclear-panel__empty">Nothing outstanding.</p>
      ) : (
        <ul className="unclear-panel__list">
          {unclear.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
