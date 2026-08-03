"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getJobsSnapshot, hydrateFromStorage, isHydrated, subscribe } from "@/features/jobs/jobStore";
import type { Job } from "@/features/jobs/types";

const EMPTY_JOBS: Job[] = [];
const getServerSnapshot = () => EMPTY_JOBS;
const getServerHydratedSnapshot = () => false;

/**
 * Reads the job store reactively. Dashboard/detail hydrate from
 * localStorage in an effect, per PLAN.md §4.5: the store is client-only, so
 * the very first paint always shows empty (matching `getServerSnapshot`)
 * and the real jobs — if any were seeded in a previous session — appear a
 * frame later. That one-frame skeleton is the accepted cost (NG-4).
 */
export function useJobs(): Job[] {
  const jobs = useSyncExternalStore(subscribe, getJobsSnapshot, getServerSnapshot);

  useEffect(() => {
    hydrateFromStorage();
  }, []);

  return jobs;
}

/**
 * RL-1 — whether `hydrateFromStorage` has run at least once on the client.
 * A screen that renders differently for "no job found (yet)" vs. "job
 * genuinely does not exist" needs this: `jobs` staying an empty array
 * before *and* after hydration (the common case — nothing was ever stored)
 * would otherwise be indistinguishable from a real not-found. Reads
 * `isHydrated()` through the same `subscribe` mechanism `useJobs` already
 * uses, rather than component-local state set inside an effect.
 */
export function useJobsHydrated(): boolean {
  return useSyncExternalStore(subscribe, isHydrated, getServerHydratedSnapshot);
}
