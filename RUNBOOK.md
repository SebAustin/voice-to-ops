# Runbook — Voice-to-Ops prototype

Operational how-to for running, verifying, and troubleshooting the prototype. For *why* things are
built this way, see `ARCHITECTURE.md`; for the full spec, see `PLAN.md`. All commands below were
run against this repo to confirm they work as documented.

## Prerequisites

- Node.js ≥ 20.9 (verified against Node 26.5.0).
- npm (this repo uses npm — a `package-lock.json` is committed).
- The repo path contains a space (`AI Factory`) — quote it in any shell command run outside npm
  scripts (npm scripts themselves handle this fine; that's exactly what `M0`'s preflight probe
  checks for).

## Run the demo (mock mode)

```bash
cd prototype
npm install
npm run demo
```

Opens on <http://localhost:3000>. No `.env.local` needed — mock mode is the default
(`MOCK_MODE=true`). In the browser: **+ New Job** → pick a fixture → **Save Job** exercises the
full transcribe → structure → report → email pipeline with zero network calls. Confirm zero
network calls yourself via the browser DevTools Network tab, or hit the health endpoint:

```bash
curl http://localhost:3000/api/health
# {"ok":true,"mode":{"speechmatics":"mock","featherless":"mock"},"model":"meta-llama/Llama-3.3-70B-Instruct"}
```

`npm run dev` is identical to `npm run demo` today (kept as a separate script name so the
one-command promise has its own stable identity independent of the dev-server command).

## Run the gate (lint / typecheck / test / build)

```bash
cd prototype
npm run check          # chains lint && typecheck && test && build
```

Run individually when iterating:

| Command | What it does |
|---|---|
| `npm run lint` | ESLint flat config, zero warnings required |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit/component tests (233 tests / 26 files, confirmed passing) |
| `npm run test:coverage` | Vitest + v8 coverage against the NFR-5 globs (`src/lib/**`, `src/features/jobs/**`, `src/features/report/**`); enforced at 80%, currently 93/84/91/95% |
| `npm run build` | Production build (also runs the TS check) |
| `npm run test:e2e` | Playwright — 10 specs across `e2e/demo.spec.ts` (8) and `e2e/a11y.spec.ts` (2). Requires Chromium: `npx playwright install chromium` (one-time) |

`npm run check` deliberately omits `test:e2e` (needs a browser install) and `scan:secrets` (needs
repo-root context) — run those two directly before a commit that touches e2e specs or
secrets-adjacent files.

`.github/workflows/ci.yml` codifies this same gate plus `test:e2e` and `scan:secrets` (and
`npm audit --audit-level=high` with `continue-on-error: true`, since 12 accepted transitive
advisories would otherwise fail the step by construction — see `SECURITY.md` §3.1/L-6). The
workflow is committed but inert until this repo is pushed to a real remote (nothing deploys in
prep, per `REQUIREMENTS.md` NG-3).

## Run the evals

```bash
cd prototype
npm run eval
```

Grades all four fixtures against `gold` (`design/AI-QUALITY.md` §3/§5): Gate A (blocking) and
Gate B (target) checks, the mutant-validated grader, and the SC-B1 keyword-extractor baseline
comparison. Writes a timestamped results file to `evals/results/<iso>-<model>.json`. In mock mode
Gate A passes trivially (`produced === gold`) — the harness's own credibility rests on
`evals/mutants.ts` and `evals/grader.test.ts`, which prove the grader actually fails the correct
named gate against 8 deliberately corrupted payloads, not just that it agrees with itself.
Read the printed summary rather than only the exit code — it reports p50/observed-max latency and
explicitly suppresses p95 below n=40 samples rather than printing a false-precision number.

## Flip to live mode when keys arrive

No live Speechmatics or Featherless key exists pre-window (`ASSUMPTIONS.md` A-1). When one does:

1. Copy `prototype/.env.example` to `prototype/.env.local` (gitignored).
2. Set the provider you're flipping, e.g.:
   ```bash
   SPEECHMATICS_MODE=live
   SPEECHMATICS_API_KEY=<key>
   ```
   or
   ```bash
   FEATHERLESS_MODE=live
   FEATHERLESS_API_KEY=<key>
   FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct   # do not downgrade to an 8B — it won't hold the schema
   ```
3. Restart the dev server. No source file changes — mode precedence is **per-provider `*_MODE` var
   wins → `MOCK_MODE` is the default for any provider that doesn't set one → absent everything,
   mock**, enforced by `env.ts` at first import. Misconfiguring a provider as `live` with no key
   fails fast with a readable error rather than silently falling back or hanging.
4. `MAX_LLM_CALLS_PER_SESSION=25` caps total model calls for the process (protects the promo
   credit from a render loop); a single structuring request costs at most 2 calls (initial +
   one repair).
5. `NEXT_PUBLIC_APP_NAME` is the only `NEXT_PUBLIC_*` var — never put a key behind a
   `NEXT_PUBLIC_*` name; an ESLint rule and a unit test on `env.ts` both enforce this.

Full contract: `PLAN.md` §4.6; template with inline comments: `prototype/.env.example`.

## Day-1 verification (build week)

Build week itself starts at `hackathon/TIMELINE.md` → **Day 1 — Aug 3**, whose first block is the
90-minute, timeboxed Day-1 verification pass (`PLAN.md` §5.3, questions V1–V6): can native.builder
call a Supabase Edge Function, does Speechmatics batch accept a temporary JWT, do the providers
allow browser-origin requests, can the Builder agent generate a working recorder, can the account
publish a public URL, and how are promo codes redeemed. Each question has a written fallback; track
credit spend against the 8-credit verification budget (`ASSUMPTIONS.md` A-14) and stop at 8 to
either upgrade the plan or fall back to the pre-computed pipeline rather than spending build budget
on "one more verification prompt."

## Troubleshooting

**Port 3000 already in use.** Next.js (Turbopack) detects this itself and picks the next free port
automatically, printing a warning:
```
⚠ Port 3000 is in use by process <pid>, using available port 3001 instead.
```
If instead you see `⨯ Another next dev server is already running` with a `PID` and a `Run kill
<pid> to stop it` line, a *second* dev server for this same project directory is already running —
kill that PID or reuse it; don't start a third.

**Playwright browser missing.** `npm run test:e2e` needs Chromium installed separately from
`npm install`:
```bash
npx playwright install chromium
```
CI does the equivalent with `npx playwright install --with-deps chromium`.

**localStorage corrupt → auto-discarded, not a crash.** `jobStore.ts`'s `hydrateFromStorage()`
never trusts the mirror blindly: invalid JSON or a non-array payload resets to an empty store with
a `console.warn`; each individual job entry is re-validated against `jobSchema` (Zod) on read, and
any entry that fails validation is dropped (also `console.warn`) rather than rendered. If the
dashboard looks emptier than expected after manually editing `localStorage`, check the browser
console for `[jobStore] Discarding a corrupt job entry...` — that's the store doing its job, not a
bug. Recover with the **Reset demo data** / **Load demo jobs** controls in the empty state.

**What a BLOCK / error panel means.** Two visually and textually distinct error states exist, and a
third quieter warning state — they are never collapsed into one generic "something went wrong":

| State | Trigger | Title | Actions |
|---|---|---|---|
| Transcription failed | Speechmatics adapter error/timeout | "Transcription failed." | `[Retry]` (resumes the same job, never resubmits audio) `[Choose different file]` |
| Malformed AI output | Featherless response fails schema validation twice (both the initial call and the one repair) | "The structured report didn't come back in the expected format." | `[Retry structuring]` (fresh request, transcript untouched) `[View raw output ▾]` |
| Warning (not an error) | Report validated, but a grounding check failed, PII was redacted, or a `dueWindow` was auto-corrected | Report renders normally with a banner + per-finding "Unverified quote" badge | none — informational |

A visible "over-length transcript" rejection is a deliberate **block**, not a silent truncation —
a dropped tail would mean a silently dropped finding, which is worse than an error the user can see
and act on.

## Secret scan — repo-root run

`npm run scan:secrets` run from inside `prototype/` only scans files under `prototype/`. Before any
commit that touches secrets-adjacent files (or before submission), run it from the **repo root**
instead so it also covers `PLAN.md`, `ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md`, and everything
under `hackathon/` — exactly where a Day-1 promo code or pasted key fragment would land:

```bash
cd "/path/to/AI Factory"     # repo root, not prototype/
node prototype/scripts/scan-secrets.mjs
```

Expected output: `OK — 0 failing findings across <N> files (0 warning(s))`. The file count is not
a fixed number — it grows every time a file is added to the repo (confirmed: it was 134 tracked
files at one point in this session and 140 shortly after, purely from adding documentation). **What
matters is the `0`, not the count.** Any nonzero finding or any warning is real and must be
investigated before proceeding — never dismissed as noise. See `SECURITY.md` §3.2 for the seven
pattern classes it checks (OpenAI-style keys, named provider-key assignments, JWT shapes, Supabase
secret/publishable keys, and a generic high-entropy catch-all over `.env*`/`.json`/`.ts`/`.md`).
