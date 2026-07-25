/**
 * UX-SPEC §7 — always present on a report, even when `unclear[]` is empty:
 * its presence is what tells a reader the model was *asked* to admit
 * ignorance. On a low-information report (fixture hvac-004) this section
 * carries the entire screen.
 */
export function UnclearPanel({ unclear }: { unclear: string[] }) {
  return (
    <section className="unclear-panel" aria-labelledby="unclear-panel-heading">
      <h3 id="unclear-panel-heading" className="unclear-panel__heading">
        Not determined on this visit{unclear.length > 0 ? ` (${unclear.length})` : ""}
      </h3>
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
