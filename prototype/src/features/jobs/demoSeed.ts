import { getFixtureById } from "@/lib/fixtures";
import type { Job } from "@/features/jobs/types";

/**
 * The four seeded demo jobs (UX-SPEC.md §3 Screen 1, Round 3 — every count
 * here is fixture-exact, not illustrative). Loaded only via the explicit
 * "Load demo jobs" action (PLAN.md §4.5); the store never auto-seeds.
 */
interface SeedMeta {
  fixtureId: string;
  jobNumber: string;
  title: string;
  context: string;
  visitDate: string;
  createdAt: string;
}

const SEED_META: SeedMeta[] = [
  {
    fixtureId: "hvac-001-rtu-critical",
    jobNumber: "#0417",
    title: "Building B rooftop unit 3",
    context: "Tuesday call",
    visitDate: "Jul 24, 2026",
    createdAt: "2026-07-24T09:00:00.000Z",
  },
  {
    fixtureId: "hvac-002-routine-pm",
    jobNumber: "#0416",
    title: "North annex split system",
    context: "Quarterly PM",
    visitDate: "Jul 23, 2026",
    createdAt: "2026-07-23T09:00:00.000Z",
  },
  {
    fixtureId: "hvac-003-hypothetical-trap",
    jobNumber: "#0415",
    title: "Retail space rooftop",
    context: "Poor afternoon cooling",
    visitDate: "Jul 22, 2026",
    createdAt: "2026-07-22T09:00:00.000Z",
  },
  {
    fixtureId: "hvac-004-messy-lowinfo",
    jobNumber: "#0414",
    title: "Callback, site not identified",
    context: "Fault not reproduced",
    visitDate: "Jul 21, 2026",
    createdAt: "2026-07-21T09:00:00.000Z",
  },
];

export function buildDemoJobs(): Job[] {
  return SEED_META.map((meta) => {
    const fixture = getFixtureById(meta.fixtureId);
    if (!fixture) {
      throw new Error(`Demo seed references unknown fixture "${meta.fixtureId}"`);
    }
    const job: Job = {
      id: meta.fixtureId,
      jobNumber: meta.jobNumber,
      title: meta.title,
      context: meta.context,
      visitDate: meta.visitDate,
      transcript: fixture.transcript,
      report: fixture.gold,
      warnings: [],
      doneActionItemIds: [],
      createdAt: meta.createdAt,
    };
    return job;
  });
}
