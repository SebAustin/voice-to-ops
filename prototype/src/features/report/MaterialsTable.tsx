import type { Material } from "@/lib/report/schema";

/**
 * UX-SPEC §7 — quantity/unit are **blank** when the schema omitted them,
 * never "—"/"0"/"N/A": this mirrors the omit-don't-guess rule the schema
 * itself enforces (R2).
 */
export function MaterialsTable({ materials }: { materials: Material[] }) {
  if (materials.length === 0) {
    return <p className="materials-table__empty">No materials logged.</p>;
  }

  return (
    <table className="materials-table">
      <caption className="sr-only">Materials required</caption>
      <thead>
        <tr>
          <th scope="col">Item</th>
          <th scope="col">Quantity</th>
          <th scope="col">Unit</th>
        </tr>
      </thead>
      <tbody>
        {materials.map((m, i) => (
          // Materials have no stable id in the schema; index is stable within a static, immutable report.
          <tr key={`${m.item}-${i}`}>
            <td>{m.item}</td>
            <td className="materials-table__qty">{m.quantity ?? ""}</td>
            <td>{m.unit ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
