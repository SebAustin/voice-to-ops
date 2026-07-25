import { z } from "zod";

/**
 * The structuring contract (design/AI-QUALITY.md §1.2/§1.7 — the single
 * authoritative schema per PLAN.md ADR-0). Ported to Zod 4's current API
 * (`z.strictObject()`, `z.int()`) per PLAN.md P7 — the §1.7 snippet compiles
 * on the legacy `.strict()` / `z.number().int()` path, but the port is
 * deliberate, semantics identical.
 */

export const SEVERITIES = ["critical", "major", "minor"] as const;
export const CATEGORIES = [
  "safety",
  "electrical",
  "refrigerant",
  "airflow",
  "mechanical",
  "controls",
  "water_drainage",
  "structural",
  "other",
] as const;
export const DUE_WINDOWS = ["immediate", "within_24h", "within_7d", "next_visit"] as const;
export const UNITS = ["each", "ft", "lb", "gal", "box"] as const;

export type Severity = (typeof SEVERITIES)[number];
export type Category = (typeof CATEGORIES)[number];
export type DueWindow = (typeof DUE_WINDOWS)[number];
export type Unit = (typeof UNITS)[number];

const findingIdPattern = /^F[1-9][0-9]*$/;
const actionIdPattern = /^A[1-9][0-9]*$/;

const findingSchema = z.strictObject({
  id: z.string().regex(findingIdPattern),
  description: z.string().min(10).max(300),
  severity: z.enum(SEVERITIES),
  category: z.enum(CATEGORIES),
  evidence: z.string().min(10).max(200),
  location: z.string().min(2).max(80).optional(),
});

const actionItemSchema = z.strictObject({
  id: z.string().regex(actionIdPattern),
  description: z.string().min(10).max(300),
  dueWindow: z.enum(DUE_WINDOWS),
  relatedFindingIds: z.array(z.string().regex(findingIdPattern)).max(4),
});

const materialSchema = z.strictObject({
  item: z.string().min(3).max(100),
  quantity: z.int().min(1).max(9999).optional(),
  unit: z.enum(UNITS).optional(),
  relatedFindingIds: z.array(z.string().regex(findingIdPattern)).max(4),
});

export const structuredReportSchema = z
  .strictObject({
    reportVersion: z.literal("1.0"),
    summary: z.string().min(20).max(500),
    findings: z.array(findingSchema).max(12),
    actionItems: z.array(actionItemSchema).max(12),
    materials: z.array(materialSchema).max(12),
    unclear: z.array(z.string().min(10).max(200)).max(5),
  })
  .superRefine((r, ctx) => {
    const ids = new Set(r.findings.map((f) => f.id));
    if (ids.size !== r.findings.length) {
      ctx.addIssue({ code: "custom", path: ["findings"], message: "duplicate finding id" });
    }
    const refs = [...r.actionItems, ...r.materials].flatMap((x) => x.relatedFindingIds);
    for (const ref of refs) {
      if (!ids.has(ref)) {
        ctx.addIssue({ code: "custom", path: ["relatedFindingIds"], message: `unknown finding id ${ref}` });
      }
    }
    for (const m of r.materials) {
      if (m.unit !== undefined && m.quantity === undefined) {
        ctx.addIssue({ code: "custom", path: ["materials"], message: "unit without quantity" });
      }
    }
  });

export type Finding = z.infer<typeof findingSchema>;
export type ActionItem = z.infer<typeof actionItemSchema>;
export type Material = z.infer<typeof materialSchema>;
export type StructuredReport = z.infer<typeof structuredReportSchema>;
