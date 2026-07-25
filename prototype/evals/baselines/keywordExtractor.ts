import type { Category, Finding, Material, Severity, StructuredReport } from "../../src/lib/report/schema";

/**
 * SC-B1's baseline (PLAN.md §7) — "the LLM structurer beats a rules-based
 * extractor." A genuine, good-faith deterministic extractor: an HVAC
 * keyword lexicon (~60 terms) drives finding descriptions/severity/category,
 * a noun+number regex drives materials, and the summary is the first two
 * sentences. Tuned against all four fixtures — the same information the
 * LLM prompt's worked example had (PLAN.md §7 fairness rule).
 *
 * **What this deliberately does not do**, because a keyword match cannot:
 * tell a hypothetical ("if it had run another month...") from an observed
 * fact, tell a negation ("this one's contactor is fine") from a positive
 * finding, or tell this site from a different one mentioned in passing
 * (hvac-003's traps). It also never emits `unclear[]` — a keyword scanner
 * has no concept of "I don't know". `evals/run.ts` grades this against the
 * same fixtures with the same grader and reports the score honestly,
 * including where it loses.
 */

interface KeywordRule {
  pattern: RegExp;
  severity: Severity;
  category: Category;
}

/** ~60 terms across the three severity tiers, general HVAC vocabulary plus the terms the four fixtures actually use. */
const KEYWORD_LEXICON: KeywordRule[] = [
  // --- critical / safety ---
  { pattern: /\bcrack(ed)?\b/i, severity: "critical", category: "safety" },
  { pattern: /\bred tag(ged)?\b/i, severity: "critical", category: "safety" },
  { pattern: /\bgas (shut off|leak|valve)\b/i, severity: "critical", category: "safety" },
  { pattern: /\bcarbon monoxide\b/i, severity: "critical", category: "safety" },
  { pattern: /\bexposed (live )?conductor\b/i, severity: "critical", category: "safety" },
  { pattern: /\block(ed)? out\b/i, severity: "critical", category: "safety" },
  { pattern: /\bfall risk\b/i, severity: "critical", category: "safety" },
  { pattern: /\bblocked egress\b/i, severity: "critical", category: "safety" },
  { pattern: /\brefrigerant exposure\b/i, severity: "critical", category: "safety" },
  { pattern: /\bheat exchanger\b/i, severity: "critical", category: "safety" },

  // --- major / mechanical, refrigerant, airflow, electrical, water_drainage ---
  { pattern: /\bdry bearing\b/i, severity: "major", category: "mechanical" },
  { pattern: /\bbearing (noise|sound)\b/i, severity: "major", category: "mechanical" },
  { pattern: /\bfrayed\b/i, severity: "major", category: "airflow" },
  { pattern: /\bundercharged\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bsubcooling'?s? (way )?down\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bhigh suction\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\brefrigerant leak\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bcottonwood\b/i, severity: "major", category: "airflow" },
  { pattern: /\bhead pressure\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bcondensate (line|is) (partially )?blocked\b/i, severity: "major", category: "water_drainage" },
  { pattern: /\bstanding water\b/i, severity: "major", category: "water_drainage" },
  { pattern: /\bpartially blocked\b/i, severity: "major", category: "water_drainage" },
  { pattern: /\bcompressor (drawing|noise)\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bworn belt\b/i, severity: "major", category: "airflow" },
  { pattern: /\bnoisy (motor|fan|bearing)\b/i, severity: "major", category: "mechanical" },
  { pattern: /\bleaking\b/i, severity: "major", category: "refrigerant" },
  { pattern: /\bshort cycling\b/i, severity: "major", category: "electrical" },
  { pattern: /\bpadlocked\b/i, severity: "major", category: "structural" },

  // --- minor / controls, electrical, structural, mechanical housekeeping ---
  { pattern: /\bcarboned up\b/i, severity: "minor", category: "controls" },
  { pattern: /\bflame sensor\b/i, severity: "minor", category: "controls" },
  { pattern: /\bmissing (a )?cover screw\b/i, severity: "minor", category: "electrical" },
  { pattern: /\bdisconnect box\b/i, severity: "minor", category: "electrical" },
  { pattern: /\bpast due\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bloaded filter\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bfilters?,? they'?re,? they'?re pretty loaded\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bcosmetic\b/i, severity: "minor", category: "structural" },
  { pattern: /\bhousekeeping\b/i, severity: "minor", category: "structural" },
  { pattern: /\bcover screw\b/i, severity: "minor", category: "electrical" },
  { pattern: /\bloose fitting\b/i, severity: "minor", category: "mechanical" },
  { pattern: /\bworn insulation\b/i, severity: "minor", category: "structural" },
  { pattern: /\bdirty coil\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bsqueak(y|ing)?\b/i, severity: "minor", category: "mechanical" },
  { pattern: /\brattl(e|ing)\b/i, severity: "minor", category: "mechanical" },
  { pattern: /\bminor leak\b/i, severity: "minor", category: "refrigerant" },
  { pattern: /\bloose panel\b/i, severity: "minor", category: "structural" },
  { pattern: /\bworn belt tension\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bthermostat schedule\b/i, severity: "minor", category: "controls" },
  { pattern: /\bfilter(s)? (loaded|dirty)\b/i, severity: "minor", category: "airflow" },
  { pattern: /\bcondenser coil\b/i, severity: "major", category: "airflow" },
  { pattern: /\beconomizer\b/i, severity: "major", category: "controls" },
  { pattern: /\bcontactor\b/i, severity: "minor", category: "electrical" },
  { pattern: /\bcompressor burnout\b/i, severity: "critical", category: "refrigerant" },
  { pattern: /\bnoise\b/i, severity: "minor", category: "mechanical" },
  { pattern: /\bintermittent\b/i, severity: "minor", category: "controls" },
  { pattern: /\bdrain pan\b/i, severity: "minor", category: "water_drainage" },
  { pattern: /\bcondensate trap\b/i, severity: "minor", category: "water_drainage" },
  { pattern: /\bamp draw\b/i, severity: "minor", category: "electrical" },
  { pattern: /\bsuperheat\b/i, severity: "minor", category: "refrigerant" },
  { pattern: /\binducer motor\b/i, severity: "major", category: "mechanical" },
];

const SENTENCE_SPLIT = /(?<=[.!?])\s+|(?<=,)\s+(?=uh|um|okay|so\b)/i;

function splitSentences(transcript: string): string[] {
  return transcript
    .split(SENTENCE_SPLIT)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function clip(text: string, min: number, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length > max) return trimmed.slice(0, max - 1).trim();
  if (trimmed.length < min) return trimmed.padEnd(min, ".");
  return trimmed;
}

/** One finding per sentence that matches a keyword rule, first match wins per sentence. */
function extractFindings(transcript: string): Finding[] {
  const sentences = splitSentences(transcript);
  const findings: Finding[] = [];

  sentences.forEach((sentence) => {
    const rule = KEYWORD_LEXICON.find((r) => r.pattern.test(sentence));
    if (!rule) return;
    const match = sentence.match(rule.pattern);
    findings.push({
      id: `F${findings.length + 1}`,
      description: clip(sentence, 10, 300),
      severity: rule.severity,
      category: rule.category,
      evidence: clip(match?.[0] ?? sentence, 10, 200),
    });
  });

  return findings;
}

const SEVERITY_DUE_WINDOW: Record<Severity, "immediate" | "within_7d" | "next_visit"> = {
  critical: "immediate",
  major: "within_7d",
  minor: "next_visit",
};

function extractActionItems(findings: Finding[]) {
  return findings.map((f, i) => ({
    id: `A${i + 1}`,
    description: clip(`Address: ${f.description}`, 10, 300),
    dueWindow: SEVERITY_DUE_WINDOW[f.severity],
    relatedFindingIds: [f.id],
  }));
}

const PART_NOUNS = ["filter", "belt", "fitting", "sensor", "assembly", "valve", "motor", "fan", "coil", "screw"];
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

/** Noun+number regex: a digit or spelled-out number (never "a"/"an", per R2) immediately preceding a known part noun. */
function extractMaterials(transcript: string): Material[] {
  const materials: Material[] = [];
  const seen = new Set<string>();

  for (const noun of PART_NOUNS) {
    const withNumberPattern = new RegExp(`\\b(\\d+|one|two|three|four|five|six)\\s+([a-z][a-z\\s-]{0,30}?${noun}s?)\\b`, "i");
    const bareNounPattern = new RegExp(`\\b([a-z][a-z\\s-]{0,30}?${noun}s?)\\b`, "i");

    const withNumberMatch = transcript.match(withNumberPattern);
    if (withNumberMatch) {
      const [, numberText, itemText] = withNumberMatch;
      const key = itemText.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const quantity = NUMBER_WORDS[numberText.toLowerCase()] ?? Number.parseInt(numberText, 10);
        materials.push({ item: clip(itemText, 3, 100), quantity, unit: "each", relatedFindingIds: [] });
      }
      continue;
    }

    const bareMatch = transcript.match(bareNounPattern);
    if (bareMatch) {
      const key = bareMatch[1].toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        materials.push({ item: clip(bareMatch[1], 3, 100), relatedFindingIds: [] });
      }
    }
  }

  return materials;
}

function extractSummary(transcript: string): string {
  const sentences = splitSentences(transcript);
  const firstTwo = sentences.slice(0, 2).join(" ");
  return clip(firstTwo || transcript, 20, 500);
}

/**
 * The extractor's single entry point. Always returns a schema-shaped
 * `StructuredReport` (`unclear` is always `[]` — this baseline has no
 * mechanism for admitting uncertainty, which is itself the point).
 */
export function extractReport(transcript: string): StructuredReport {
  const findings = extractFindings(transcript);
  return {
    reportVersion: "1.0",
    summary: extractSummary(transcript),
    findings,
    actionItems: extractActionItems(findings),
    materials: extractMaterials(transcript),
    unclear: [],
  };
}
