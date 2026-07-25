import type { Category } from "@/lib/report/schema";

/**
 * UX-SPEC §7 — mono, lowercase, muted metadata. Renders the raw enum value
 * (e.g. `water_drainage`) so it matches the schema a judge may be shown
 * alongside.
 */
export function CategoryChip({ category }: { category: Category }) {
  return <span className="category-chip">{category}</span>;
}
