"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getJobsSnapshot, hydrateFromStorage, subscribe } from "@/features/jobs/jobStore";
import type { Job } from "@/features/jobs/types";

const EMPTY_JOBS: Job[] = [];
const getServerSnapshot = () => EMPTY_JOBS;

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
