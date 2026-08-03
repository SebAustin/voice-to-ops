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
/** RL-1 — true once `hydrateFromStorage` has run on the client at least
 * once. Exposed via the same `subscribe`/`notify` mechanism as `jobs`
 * (rather than component-local state set inside an effect) so a screen
 * that needs to distinguish "still loading" from "genuinely not found" can
 * read it with `useSyncExternalStore`, consistent with how the rest of
 * this store already synchronizes with React. */
let hydrated = false;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of listeners) listener();
}

/**
 * RM-1 — `localStorage.setItem` can throw (Safari private-mode storage
 * denial, quota exceeded) and this was previously uncaught: since every
 * mutator calls `persist()` immediately before `notify()`, an uncaught
 * throw here aborted the mutator entirely, so `notify()` never ran and the
 * in-memory `jobs` array (already updated by the caller) never reached
 * subscribers — a job that "saved" (the toast fired, because the caller's
 * own post-save navigation had already happened) could then vanish from
 * the dashboard on the very next render. In-memory state is always the
 * source of truth for the current tab; a failed persist only means the
 * change won't survive a reload, which is now clearly logged rather than
 * silently losing data.
 */
function persist(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(JOB_STORE_STORAGE_KEY, JSON.stringify(jobs));
  } catch (err) {
    console.warn(
      "[jobStore] Failed to persist jobs to localStorage (quota exceeded or private-mode storage denial). " +
        "In-memory state for this tab is unaffected, but this change will not survive a reload.",
      err,
    );
  }
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getJobsSnapshot(): Job[] {
  return jobs;
}

/** RL-1 — see the `hydrated` module variable above. `false` on the server
 * snapshot (there is nothing to hydrate from during SSR). */
export function isHydrated(): boolean {
  return hydrated;
}

/**
 * Reads the localStorage mirror once. Safe to call multiple times
 * (idempotent if unchanged). Always marks the store hydrated and notifies
 * subscribers exactly once per call, on every path (including "nothing was
 * ever stored"), so `isHydrated()` reliably flips even when `jobs` itself
 * doesn't change — the case a screen most needs to distinguish from "no
 * data yet".
 *
 * SECURITY.md L-3 — every entry is Zod-validated against `jobSchema` before
 * it reaches `jobs`; a corrupt or wrong-shaped entry is dropped with a
 * `console.warn` rather than trusted via an unchecked cast. Never throws:
 * invalid JSON, a non-array payload, and a per-entry schema mismatch are all
 * handled without crashing the app.
 */
export function hydrateFromStorage(): void {
  if (typeof window === "undefined") return;
  hydrated = true;

  const raw = window.localStorage.getItem(JOB_STORE_STORAGE_KEY);
  if (!raw) {
    notify();
    return;
  }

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

/**
 * RM-2 — no cross-tab sync existed: two tabs each hold their own in-memory
 * `jobs` array, and `persist()`'s whole-array last-writer-wins overwrite
 * meant a save in tab A, followed by any mutation at all in tab B, silently
 * dropped A's job from what B (and then localStorage) considers current.
 * The browser's `storage` event fires in *other* tabs whenever a `storage`
 * write happens in this one — re-hydrating on it is the minimal fix: it
 * does not merge concurrent edits (still last-writer-wins), but a tab is at
 * least never left showing stale data after another tab's write completes.
 * Registered once per page load, guarded for SSR/the test environment.
 */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === JOB_STORE_STORAGE_KEY) {
      hydrateFromStorage();
    }
  });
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
