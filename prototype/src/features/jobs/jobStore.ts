import { buildDemoJobs } from "@/features/jobs/demoSeed";
import { jobSchema } from "@/features/jobs/jobSchema";
import { JOB_STORE_STORAGE_KEY, type Job } from "@/features/jobs/types";

/**
 * In-memory store + localStorage mirror (PLAN.md §4.5). Starts genuinely
 * empty and is never auto-seeded — "Load demo jobs" and "Reset demo data"
 * are the only ways state changes, so the dashboard empty state stays a
 * reachable, demonstrable screen rather than dead code.
 *
 * A plain module-level store subscribed via `useSyncExternalStore`
 * (React/Next built-in) rather than a state-management library: the whole
 * store is "an array of jobs plus four actions", which does not earn a new
 * dependency in a throwaway prototype.
 */

type Listener = () => void;

let jobs: Job[] = [];
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of listeners) listener();
}

function persist(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(JOB_STORE_STORAGE_KEY, JSON.stringify(jobs));
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getJobsSnapshot(): Job[] {
  return jobs;
}

/**
 * Reads the localStorage mirror once. Safe to call multiple times
 * (idempotent if unchanged).
 *
 * SECURITY.md L-3 — every entry is Zod-validated against `jobSchema` before
 * it reaches `jobs`; a corrupt or wrong-shaped entry is dropped with a
 * `console.warn` rather than trusted via an unchecked cast. Never throws:
 * invalid JSON, a non-array payload, and a per-entry schema mismatch are all
 * handled without crashing the app.
 */
export function hydrateFromStorage(): void {
  if (typeof window === "undefined") return;
  const raw = window.localStorage.getItem(JOB_STORE_STORAGE_KEY);
  if (!raw) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("[jobStore] Corrupt localStorage mirror (invalid JSON) — starting from empty.");
    jobs = [];
    notify();
    return;
  }

  if (!Array.isArray(parsed)) {
    console.warn("[jobStore] Corrupt localStorage mirror (expected an array) — starting from empty.");
    jobs = [];
    notify();
    return;
  }

  const validJobs: Job[] = [];
  for (const entry of parsed) {
    const result = jobSchema.safeParse(entry);
    if (result.success) {
      validJobs.push(result.data);
    } else {
      console.warn("[jobStore] Discarding a corrupt job entry from localStorage:", result.error.message);
    }
  }
  jobs = validJobs;
  notify();
}

export function loadDemoJobs(): void {
  jobs = buildDemoJobs();
  persist();
  notify();
}

export function resetDemoData(): void {
  jobs = [];
  persist();
  notify();
}

export function saveJob(job: Job): void {
  jobs = [job, ...jobs.filter((j) => j.id !== job.id)];
  persist();
  notify();
}

export function getJobById(id: string): Job | undefined {
  return jobs.find((j) => j.id === id);
}

export function toggleActionItemDone(jobId: string, actionItemId: string): void {
  jobs = jobs.map((job) => {
    if (job.id !== jobId) return job;
    const isDone = job.doneActionItemIds.includes(actionItemId);
    const doneActionItemIds = isDone
      ? job.doneActionItemIds.filter((id) => id !== actionItemId)
      : [...job.doneActionItemIds, actionItemId];
    return { ...job, doneActionItemIds };
  });
  persist();
  notify();
}
