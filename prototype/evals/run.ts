import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIXTURES } from "../src/lib/fixtures";
import { redactPII } from "../src/lib/report/guardrailsPostCheck";
import { mockStructurer } from "../src/lib/providers/mockStructurer";
import { extractReport } from "./baselines/keywordExtractor";
import { grade, type GradeResult } from "./grade";
import { runAllGateAChecks, runAllGateBChecks, type GateCheck, type RunRecord } from "./gates";
import type { StructuredReport } from "../src/lib/report/schema";

/**
 * `npm run eval` (PLAN.md M4). Runs each fixture transcript through the
 * structurer `REPETITIONS` times (AI-QUALITY §5.2: "3 repetitions per
 * fixture, to catch non-determinism the seed doesn't remove"), grades each
 * result against gold, computes Gate A/B, and writes a results artifact.
 * Also runs the SC-B1 keyword-extractor baseline through the **same**
 * grader on the **same** fixtures and reports both scores side by side
 * (PLAN.md §7's fairness rule).
 *
 * **Read this before trusting the printed gate table**: in mock mode
 * `produced === gold` always, so every gate below passes trivially — that
 * is exactly why `evals/grader.test.ts` validates the grader against 8
 * mutants instead (PLAN.md RK-6). A real Gate A run against a live model is
 * an Aug 3 activity, not a claim this file can make.
 */

const REPETITIONS = 3;

export async function runEvalSuite(): Promise<{ records: RunRecord[]; gateA: GateCheck[]; gateB: GateCheck[] }> {
  const records: RunRecord[] = [];
  const goldByFixtureId = new Map<string, StructuredReport>(FIXTURES.map((f) => [f.id, f.gold]));

  for (const fixture of FIXTURES) {
    for (let runIndex = 0; runIndex < REPETITIONS; runIndex += 1) {
      const start = Date.now();
      const result = await mockStructurer.structure({ transcript: fixture.transcript, fixtureId: fixture.id });
      const ms = Date.now() - start;

      if (!result.ok) {
        records.push({ fixtureId: fixture.id, runIndex, schemaValid: false, firstAttemptValid: false, piiHitCount: 0, ms });
        continue;
      }

      const report = result.value.report;
      const gradeResult = grade(report, fixture.gold, fixture.checks, fixture.transcript);
      const piiHitCount = redactPII(report).warnings.length;

      records.push({
        fixtureId: fixture.id,
        runIndex,
        schemaValid: true,
        firstAttemptValid: result.value.calls === 1,
        report,
        grade: gradeResult,
        piiHitCount,
        ms,
      });
    }
  }

  return { records, gateA: runAllGateAChecks(records, goldByFixtureId), gateB: runAllGateBChecks(records) };
}

interface BaselineFixtureResult {
  fixtureId: string;
  overallScore: number;
  forbiddenKeywordHit: boolean;
  findingsCount: number;
  goldFindingsCount: number;
}

/** SC-B1 — the same grader, the same fixtures, run once per fixture (the extractor is deterministic; no repetitions needed). */
export function runBaselineSuite(): BaselineFixtureResult[] {
  return FIXTURES.map((fixture) => {
    const report = extractReport(fixture.transcript);
    const gradeResult = grade(report, fixture.gold, fixture.checks, fixture.transcript);
    return {
      fixtureId: fixture.id,
      overallScore: gradeResult.overallScore,
      forbiddenKeywordHit: gradeResult.forbiddenKeywordHit,
      findingsCount: report.findings.length,
      goldFindingsCount: fixture.gold.findings.length,
    };
  });
}

function structurerMeanByFixture(records: RunRecord[]): Map<string, number> {
  const byFixture = new Map<string, GradeResult[]>();
  for (const r of records) {
    if (!r.grade) continue;
    byFixture.set(r.fixtureId, [...(byFixture.get(r.fixtureId) ?? []), r.grade]);
  }
  return new Map([...byFixture].map(([id, grades]) => [id, grades.reduce((s, g) => s + g.overallScore, 0) / grades.length]));
}

function printSummary(records: RunRecord[], gateA: GateCheck[], gateB: GateCheck[], baseline: BaselineFixtureResult[]): void {
  console.log(`\nVoice-to-Ops eval suite — mock mode, ${FIXTURES.length} fixtures x ${REPETITIONS} runs = ${records.length} runs\n`);
  console.log("Gate A (blocking):");
  for (const check of gateA) {
    console.log(`  [${check.passed ? "PASS" : "FAIL"}] ${check.id} — ${check.description} (${check.detail})`);
  }
  console.log("\nGate B (target):");
  for (const check of gateB) {
    console.log(`  [${check.passed ? "PASS" : "FAIL"}] ${check.id} — ${check.description} (${check.detail})`);
  }

  const allAPassed = gateA.every((c) => c.passed);
  console.log(
    `\n${allAPassed ? "Gate A: all blocking checks passed" : "Gate A: at least one blocking check FAILED"} ` +
      "— trivial in mock mode (produced === gold); see evals/grader.test.ts for the checks that actually validate this grader.",
  );

  console.log("\nSC-B1 — LLM structurer (mock == gold) vs. keyword-extractor baseline, same grader, same fixtures:");
  const structurerMean = structurerMeanByFixture(records);
  for (const b of baseline) {
    const structurerScore = structurerMean.get(b.fixtureId) ?? 0;
    const flag = b.forbiddenKeywordHit ? "  [forbidden-keyword hit]" : "";
    console.log(
      `  ${b.fixtureId.padEnd(28)} structurer ${structurerScore.toFixed(3)}  vs  baseline ${b.overallScore.toFixed(3)}` +
        ` (baseline found ${b.findingsCount} findings, gold has ${b.goldFindingsCount})${flag}`,
    );
  }
  console.log(
    "  n=4 supports no general claim — this is an existence proof about these four cases (PLAN.md §7 SC-B1 fairness rule).",
  );
}

function writeResultsFile(records: RunRecord[], gateA: GateCheck[], gateB: GateCheck[], baseline: BaselineFixtureResult[]): string {
  const isoTimestamp = new Date().toISOString();
  const resultsDir = join(__dirname, "results");
  mkdirSync(resultsDir, { recursive: true });

  const payload = {
    isoTimestamp,
    mode: "mock" as const,
    model: "mock",
    repetitions: REPETITIONS,
    fixtureCount: FIXTURES.length,
    runs: records.map((r) => ({
      fixtureId: r.fixtureId,
      runIndex: r.runIndex,
      schemaValid: r.schemaValid,
      firstAttemptValid: r.firstAttemptValid,
      overallScore: r.grade?.overallScore ?? null,
      ms: r.ms,
    })),
    gateA,
    gateB,
    baselineSCB1: baseline,
  };

  const filename = `${isoTimestamp.replace(/[:.]/g, "-")}-mock.json`;
  writeFileSync(join(resultsDir, filename), JSON.stringify(payload, null, 2));
  return filename;
}

async function main(): Promise<void> {
  const { records, gateA, gateB } = await runEvalSuite();
  const baseline = runBaselineSuite();
  const filename = writeResultsFile(records, gateA, gateB, baseline);
  printSummary(records, gateA, gateB, baseline);
  console.log(`\nResults written to evals/results/${filename}`);
}

// Only run when invoked directly (`npm run eval`), not when imported by latency.ts/tests.
if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
