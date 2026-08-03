import { contentWords, isEvidenceGrounded, norm } from "../src/lib/report/grounding";
import type { FixtureChecks } from "../src/lib/fixtures";
import type { ActionItem, Finding, Material, StructuredReport } from "../src/lib/report/schema";

/**
 * The grader (design/AI-QUALITY.md §5.1) — a pure function, no network, no
 * model. `grade(produced, gold, checks, transcript) => GradeResult`.
 *
 * Mock mode makes `produced === gold` trivially, which is why `evals/grader.test.ts`
 * validates this file against 8 deliberately-perturbed reports (`evals/mutants.ts`)
 * rather than trusting a green run against fixtures it cannot fail (PLAN.md RK-6).
 */

export interface FieldScore {
  field: string;
  score: number; // 0-1
  passed: boolean;
}

export interface GradeResult {
  fieldScores: FieldScore[];
  /** Mean of `fieldScores` — forced to 0 if `forbiddenKeywordHit` (§5.1: "a hit is an automatic fixture failure"). */
  overallScore: number;
  forbiddenKeywordHit: boolean;
  findingsLengthExact: boolean;
  severityMixExact: boolean;
  evidenceGrounded: { hits: number; total: number };
  descriptionGrounded: { hits: number; total: number };
  unclearAdvisory: { producedCount: number; goldCount: number; withinTolerance: boolean };
}

/** Word-overlap count, used both to rank greedy-match candidates and as a matching score. */
function overlapCount(gold: string, produced: string): number {
  const goldWords = new Set(contentWords(gold));
  return contentWords(produced).filter((w) => goldWords.has(w)).length;
}

/** `|hits| / |gold content words|` — described in AI-QUALITY §5.1 as "Jaccard-style" (it is not a true Jaccard index). */
function overlapRatio(goldText: string, producedText: string): number {
  const goldWords = contentWords(goldText);
  if (goldWords.length === 0) return 0;
  const producedWords = new Set(contentWords(producedText));
  const hits = goldWords.filter((w) => producedWords.has(w)).length;
  return hits / goldWords.length;
}

export interface MatchResult<T> {
  pairs: Array<{ produced: T; gold: T }>;
  unmatchedProduced: T[];
  unmatchedGold: T[];
}

/**
 * Greedy maximum-overlap matching (AI-QUALITY §5.1): score every produced x
 * gold pair, take the highest-scoring pair, remove both, repeat. Stops once
 * no remaining pair shares any content word — the rest are false
 * positives/misses, not forced matches.
 */
export function greedyMatch<T>(produced: T[], gold: T[], textOf: (item: T) => string): MatchResult<T> {
  const remainingProduced = [...produced];
  const remainingGold = [...gold];
  const pairs: Array<{ produced: T; gold: T }> = [];

  while (remainingProduced.length > 0 && remainingGold.length > 0) {
    let best = { pi: -1, gi: -1, score: 0 };
    for (let pi = 0; pi < remainingProduced.length; pi += 1) {
      for (let gi = 0; gi < remainingGold.length; gi += 1) {
        const score = overlapCount(textOf(remainingGold[gi]), textOf(remainingProduced[pi]));
        if (score > best.score) best = { pi, gi, score };
      }
    }
    if (best.pi === -1) break; // no remaining pair shares any content word
    pairs.push({ produced: remainingProduced[best.pi], gold: remainingGold[best.gi] });
    remainingProduced.splice(best.pi, 1);
    remainingGold.splice(best.gi, 1);
  }

  return { pairs, unmatchedProduced: remainingProduced, unmatchedGold: remainingGold };
}

function gradeSummary(produced: string, checks: FixtureChecks): FieldScore {
  const lengthOk = produced.length >= 20 && produced.length <= 500;
  const normalized = norm(produced);
  const matchedGroups = checks.summaryMustMention.filter((group) => group.some((syn) => normalized.includes(norm(syn))));
  const mentionRatio = checks.summaryMustMention.length === 0 ? 1 : matchedGroups.length / checks.summaryMustMention.length;
  const noForbidden = !checks.summaryMustNotMention.some((term) => normalized.includes(norm(term)));

  return {
    field: "summary",
    score: (Number(lengthOk) + mentionRatio + Number(noForbidden)) / 3,
    passed: lengthOk && mentionRatio >= 0.8 && noForbidden,
  };
}

function severityMix(findings: Finding[]): Record<"critical" | "major" | "minor", number> {
  return findings.reduce(
    (acc, f) => ({ ...acc, [f.severity]: acc[f.severity] + 1 }),
    { critical: 0, major: 0, minor: 0 },
  );
}

/** normalize() + drop a trailing "s"; exact match or >=0.5 content-word overlap (AI-QUALITY §5.1). */
function materialItemMatches(goldItem: string, producedItem: string): boolean {
  const stripS = (s: string) => (s.endsWith("s") ? s.slice(0, -1) : s);
  if (stripS(norm(goldItem)) === stripS(norm(producedItem))) return true;
  return overlapRatio(goldItem, producedItem) >= 0.5;
}

/**
 * RM-13 — previously scanned `findings[].description`/`.evidence` only, so
 * contamination that leaked into an action item, a material name, or an
 * unclear entry passed A3 undetected. Extended to those three.
 *
 * Deliberately **not** extended to `report.summary`: verified against
 * hvac-002-routine-pm (a routine-PM fixture whose whole point is
 * confirming several normally-forbidden terms — belt, superheat, amp,
 * thermostat, coil — were checked and found fine) that the gold summary
 * legitimately *names* those terms in a "checked, no issue" sentence. A3's
 * actual intent is "did the model invent one of these as a problem", which
 * only findings/actionItems/materials/unclear (things the model asserts
 * happened or is outstanding) can do — the summary's job is precisely to
 * mention what was inspected, including items that turned out fine.
 * Confirmed via `grade.test.ts`'s gold-against-itself suite, which would
 * fail this exact fixture otherwise (a real false positive, not a gap).
 */
function hasAnyForbiddenKeyword(report: StructuredReport, forbidden: string[]): boolean {
  if (forbidden.length === 0) return false;
  const haystacks = [
    ...report.findings.flatMap((f) => [f.description, f.evidence]),
    ...report.actionItems.map((a) => a.description),
    ...report.materials.map((m) => m.item),
    ...report.unclear,
  ].map((s) => norm(s));
  return forbidden.some((term) => haystacks.some((h) => h.includes(norm(term))));
}

export function grade(produced: StructuredReport, gold: StructuredReport, checks: FixtureChecks, transcript: string): GradeResult {
  const fieldScores: FieldScore[] = [];
  const push = (field: string, score: number, passed: boolean) => fieldScores.push({ field, score, passed });

  push("reportVersion", produced.reportVersion === gold.reportVersion ? 1 : 0, produced.reportVersion === gold.reportVersion);
  fieldScores.push(gradeSummary(produced.summary, checks));

  const findingsLengthExact = produced.findings.length === checks.findingsCount;
  push("findings.length", findingsLengthExact ? 1 : 0, findingsLengthExact);

  const producedMix = severityMix(produced.findings);
  const severityMixExact =
    producedMix.critical === checks.requiredSeverities.critical &&
    producedMix.major === checks.requiredSeverities.major &&
    producedMix.minor === checks.requiredSeverities.minor;
  push("findings.severityMix", severityMixExact ? 1 : 0, severityMixExact);

  const findingMatch = greedyMatch(produced.findings, gold.findings, (f) => `${f.description} ${f.evidence}`);
  const findingIdMap = new Map(findingMatch.pairs.map((p) => [p.produced.id, p.gold.id]));

  let evidenceHits = 0;
  let descriptionHits = 0;
  for (const { produced: p, gold: g } of findingMatch.pairs) {
    push("finding.severity", p.severity === g.severity ? 1 : 0, p.severity === g.severity);
    push("finding.category", p.category === g.category ? 1 : 0, p.category === g.category);

    const descScore = overlapRatio(g.description, p.description);
    push("finding.description", descScore, descScore >= 0.4);
    if (descScore >= 0.4) descriptionHits += 1;

    const grounded = isEvidenceGrounded(p.evidence, transcript);
    push("finding.evidence", grounded ? 1 : 0, grounded);
    if (grounded) evidenceHits += 1;

    const locationOk = g.location === undefined ? true : p.location !== undefined && overlapCount(g.location, p.location) >= 1;
    push("finding.location", locationOk ? 1 : 0, locationOk);
  }

  const actionMatch = greedyMatch(produced.actionItems, gold.actionItems, (a) => a.description);
  for (const { produced: p, gold: g } of actionMatch.pairs) {
    push("action.dueWindow", p.dueWindow === g.dueWindow ? 1 : 0, p.dueWindow === g.dueWindow);
    const descScore = overlapRatio(g.description, p.description);
    push("action.description", descScore, descScore >= 0.4);

    const mappedProducedIds = new Set(p.relatedFindingIds.map((id) => findingIdMap.get(id) ?? id));
    const goldIds = new Set(g.relatedFindingIds);
    const setsEqual = mappedProducedIds.size === goldIds.size && [...mappedProducedIds].every((id) => goldIds.has(id));
    push("action.relatedFindingIds", setsEqual ? 1 : 0, setsEqual);
  }

  const actionLengthExact = produced.actionItems.length === checks.actionItemsCount;
  push("actionItems.length", actionLengthExact ? 1 : 0, actionLengthExact);

  const materialMatch = greedyMatch(produced.materials, gold.materials, (m) => m.item);
  for (const { produced: p, gold: g } of materialMatch.pairs) {
    const itemOk = materialItemMatches(g.item, p.item);
    push("material.item", itemOk ? 1 : 0, itemOk);
    const quantityOk = (g.quantity === undefined) === (p.quantity === undefined) && (g.quantity === undefined || g.quantity === p.quantity);
    push("material.quantity", quantityOk ? 1 : 0, quantityOk);
    const unitOk = (g.unit === undefined) === (p.unit === undefined) && (g.unit === undefined || g.unit === p.unit);
    push("material.unit", unitOk ? 1 : 0, unitOk);
  }

  const materialsLengthExact = produced.materials.length === checks.materialsCount;
  push("materials.length", materialsLengthExact ? 1 : 0, materialsLengthExact);

  const forbiddenKeywordHit = hasAnyForbiddenKeyword(produced, checks.forbiddenFindingKeywords);

  const unclearWithinTolerance = Math.abs(produced.unclear.length - gold.unclear.length) <= checks.unclearCountTolerance;

  const overallScore = forbiddenKeywordHit
    ? 0
    : fieldScores.reduce((sum, f) => sum + f.score, 0) / Math.max(fieldScores.length, 1);

  return {
    fieldScores,
    overallScore,
    forbiddenKeywordHit,
    findingsLengthExact,
    severityMixExact,
    evidenceGrounded: { hits: evidenceHits, total: findingMatch.pairs.length },
    descriptionGrounded: { hits: descriptionHits, total: findingMatch.pairs.length },
    unclearAdvisory: {
      producedCount: produced.unclear.length,
      goldCount: gold.unclear.length,
      withinTolerance: unclearWithinTolerance,
    },
  };
}

/** Convenience export for gates that need to inspect findings directly (A5). */
export function criticalFindingMatches(report: StructuredReport, keyword: string): boolean {
  const criticals = report.findings.filter((f) => f.severity === "critical");
  return criticals.length === 1 && norm(`${criticals[0].description} ${criticals[0].evidence}`).includes(norm(keyword));
}

export function actionItemById(items: ActionItem[], id: string): ActionItem | undefined {
  return items.find((a) => a.id === id);
}

export function materialByItem(items: Material[], item: string): Material | undefined {
  return items.find((m) => norm(m.item) === norm(item));
}
