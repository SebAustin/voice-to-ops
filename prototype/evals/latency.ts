import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Latency reporting (PLAN.md §7, AI-QUALITY §5.3). Statistics are computed
 * only from `evals/results/*.json` — never from the UI's dev-panel step
 * timer, which is an operator convenience, not a measurement instrument.
 *
 * Reporting rules: **p50 requires n >= 12** (4 fixtures x 3 runs, the
 * standard suite); **p95 is not reported below n >= 40** — with 12 samples
 * the 95th percentile is the maximum wearing a hat, and quoting it would be
 * false precision. Until a 40-sample run exists, report p50 and the
 * observed maximum, and flag the p95 line as unverified.
 */

export interface LatencySample {
  fixtureId: string;
  ms: number;
}

export interface LatencyReport {
  n: number;
  p50: number | null;
  p50Suppressed: boolean;
  observedMax: number | null;
  p95: number | null;
  p95Suppressed: boolean;
  /** design/AI-QUALITY.md §5.3 Round-3 escalation rule. */
  escalationTriggered: boolean;
}

const MIN_N_FOR_P50 = 12;
const MIN_N_FOR_P95 = 40;
const ESCALATION_THRESHOLD_MS = 30_000;

function percentile(sorted: number[], p: number): number {
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(Math.max(index, 0), sorted.length - 1)];
}

/**
 * RM-14 — a non-finite `ms` (`NaN`/`undefined`/`Infinity` from a corrupt or
 * partially-written results record) previously propagated straight into
 * the sort and the percentile/max computations, silently corrupting the
 * reported statistics. Filtered out here rather than at every call site.
 */
export function computeLatencyReport(samples: LatencySample[]): LatencyReport {
  const values = [...samples.map((s) => s.ms)].filter((ms) => Number.isFinite(ms)).sort((a, b) => a - b);
  const n = values.length;

  const p50Suppressed = n < MIN_N_FOR_P50;
  const p95Suppressed = n < MIN_N_FOR_P95;

  return {
    n,
    p50: p50Suppressed ? null : percentile(values, 50),
    p50Suppressed,
    observedMax: n === 0 ? null : values[n - 1],
    p95: p95Suppressed ? null : percentile(values, 95),
    p95Suppressed,
    escalationTriggered: n > 0 && values[n - 1] > ESCALATION_THRESHOLD_MS,
  };
}

interface ResultsFileRun {
  fixtureId: string;
  ms: number;
}
interface ResultsFile {
  runs: ResultsFileRun[];
}

/** Reads every `evals/results/*.json` artifact and pools their `runs[].ms` samples. */
export function readAllLatencySamples(resultsDir: string = join(__dirname, "results")): LatencySample[] {
  let files: string[];
  try {
    files = readdirSync(resultsDir).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }

  return files.flatMap((file) => {
    try {
      const parsed = JSON.parse(readFileSync(join(resultsDir, file), "utf8")) as ResultsFile;
      return (parsed.runs ?? []).map((r) => ({ fixtureId: r.fixtureId, ms: r.ms }));
    } catch (err) {
      // RM-14 — a non-results JSON file (or a corrupt one) in the directory
      // is skipped, not fatal, but silently skipping it previously gave no
      // signal that a results file was ever unusable. `warn` here, unlike
      // `computeLatencyReport`'s finite-filter above, catches parse/read
      // failures rather than merely-corrupt-but-parseable `ms` values.
      console.warn(`[latency] Skipping unusable results file "${file}": ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  });
}

function printReport(report: LatencyReport): void {
  console.log(`\nLatency report — n = ${report.n} samples pooled from evals/results/*.json\n`);
  console.log(report.p50Suppressed ? `  p50: unavailable (n < ${MIN_N_FOR_P50})` : `  p50: ${report.p50} ms`);
  console.log(`  observed max: ${report.observedMax ?? "n/a"} ms`);
  console.log(
    report.p95Suppressed
      ? `  p95: UNVERIFIED — suppressed below n = ${MIN_N_FOR_P95} (would be false precision with only ${report.n} samples)`
      : `  p95: ${report.p95} ms`,
  );
  if (report.escalationTriggered) {
    console.log(
      `\n  ESCALATION: observed max exceeds ${ESCALATION_THRESHOLD_MS / 1000}s — switch FEATHERLESS_MODEL to Qwen/Qwen3-32B before touching any timeout (AI-QUALITY §5.3, PLAN.md RK-9).`,
    );
  }
}

if (require.main === module) {
  const samples = readAllLatencySamples();
  printReport(computeLatencyReport(samples));
}
