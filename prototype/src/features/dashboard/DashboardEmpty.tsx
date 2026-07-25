import { Button } from "@/components/ui/Button";

type DashboardEmptyProps = {
  onStartFirstJob: () => void;
  onLoadDemoJobs: () => void;
};

/**
 * The dashboard's genuine first-run state (UX-SPEC §5.1). The job store
 * starts empty and is never auto-seeded, so this is always reachable — not
 * dead code behind a seeding shortcut.
 *
 * Both actions are wired to no-ops in M1: the job store (`Load demo jobs`)
 * and the capture pipeline (`Start your first job`) are M2/M3 work.
 */
export function DashboardEmpty({ onStartFirstJob, onLoadDemoJobs }: DashboardEmptyProps) {
  return (
    <div className="dashboard-empty">
      <h2 className="dashboard-empty__title">No jobs yet.</h2>
      <p className="dashboard-empty__body">
        Dictate a site note and get a structured report in under a minute.
      </p>
      <div className="dashboard-empty__actions">
        <Button variant="primary" onClick={onStartFirstJob}>
          Start your first job
        </Button>
        <Button variant="ghost" onClick={onLoadDemoJobs}>
          Load demo jobs
        </Button>
      </div>
    </div>
  );
}
