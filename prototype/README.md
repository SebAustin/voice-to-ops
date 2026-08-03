# Voice-to-Ops — prototype

Throwaway Next.js prototype for the Voice-to-Ops AI Factory hackathon prep. See the repo root
`PLAN.md`, `REQUIREMENTS.md`, `design/UX-SPEC.md` and `design/AI-QUALITY.md` for the authoritative
spec — this README only covers running and verifying this directory.

**This is not the hackathon submission.** It exists to de-risk the schema, prompt, guardrails,
screens and secrets topology before the native.builder build week (Aug 3–10, 2026). See
`PLAN.md` §1 for the full framing.

**Live rehearsal deploy:** <https://voice-to-ops-prototype.vercel.app> — this is a mock-mode
deployment of this exact directory (Vercel, zero provider keys), used to rehearse the demo path
and to run the e2e suite against a real deployed URL. It is **not** the hackathon entry — see the
root `README.md`'s framing note.

## Status

All of PLAN.md's milestones (M0–M5) are implemented:

- **M0–M1 — scaffold**: tooling, design tokens, app shell.
- **M2 — mock pipeline**: fixture-driven transcribe/structure routes, the input/output
  guardrails (I-1..I-7, O-1..O-11), zero network calls, zero keys.
- **M3 — full screen set**: dashboard (empty/seeded), Capture (source → pipeline → review, with
  both distinct error states and the §5.3b warning banner), Job Detail, and the follow-up email
  slide-over.
- **M4 — eval harness**: `npm run eval` grades all four fixtures against gold, including a
  mutant-validated grader (proven to actually detect 8 classes of deviation, not just compare
  `produced === gold`) and a keyword-extractor baseline for a fair Gate-A/B comparison.
- **M5 — live adapters**: `speechmaticsTranscriber.ts` and `featherlessStructurer.ts` are
  code-complete (request-shape tests against a mocked `fetch`) but **unexercised against a real
  API** — no provider key exists pre-window (`ASSUMPTIONS.md` C-2); first live exercise happens
  Aug 3.

Verified as of this writing: **307 unit/component tests** (Vitest) across 31 files, **12 E2E
specs** (Playwright, one demo-path suite + one accessibility suite), and coverage over the
NFR-5-named globs (`src/lib/**`, `src/features/jobs/**`, `src/features/report/**`) at
**93% statements / 84% branches / 90% functions / 95% lines** — all above the enforced 80%
threshold (`npm run test:coverage`).

## Requirements

- Node.js ≥ 20.9 (tested on Node 26.5.0)
- npm (this repo uses npm, not pnpm/yarn)
- The repo path contains a space (`AI Factory`) — quote it in any shell command run outside npm
  scripts.

## Getting started

```bash
cd prototype
npm install
npm run dev
```

Open <http://localhost:3000>. No `.env.local` is required — the app runs in mock mode by
default (`MOCK_MODE=true`, see `.env.example`).

## Scripts

**`npm run demo` is THE single documented command** (REQUIREMENTS.md SC-1 — "one command, zero
config, deterministic"): it starts the app in mock mode with zero env configuration and zero
network calls; the fixture-in → structured-report-out pipeline is then driven from the running
UI (`+ New Job` → pick a fixture → Save). It is currently identical to `npm run dev` — a distinct
named entry point so the one-command promise has its own stable name independent of the dev-server
script.

| Script | What it does |
|---|---|
| `npm run demo` | **The one documented command (SC-1)** — starts the app in mock mode, zero config, zero network calls |
| `npm run dev` | Start the Next.js dev server (identical to `demo` today; kept separate for intent) |
| `npm run build` | Production build (also runs the TypeScript check) |
| `npm run start` | Serve a production build |
| `npm run lint` | ESLint (flat config), zero warnings required |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit/component tests |
| `npm run test:coverage` | Vitest with v8 coverage against the NFR-5 thresholds (`src/lib/**`, `src/features/jobs/**`, `src/features/report/**`) |
| `npm run test:e2e` | Playwright specs — demo path + accessibility (installs browsers separately: `npx playwright install chromium`) |
| `npm run eval` | Runs the M4 eval harness: grades all four fixtures against gold (design/AI-QUALITY.md §3/§5), including the mutant-validated grader and the SC-B1 keyword-extractor baseline |
| `npm run scan:secrets` | Repo-local secret scanner (PLAN.md §10) — no external service, no dependency |
| `npm run check` | Chains `lint && typecheck && test && build` — the local CI-equivalent gate, run before any commit |

**CI-equivalent gate**, run before any commit:

```bash
npm run check
```

(`npm run check` omits `test:e2e` and `scan:secrets`, which need a browser install / repo-root
context respectively — run those two directly when touching e2e specs or before a commit that
touches secrets-adjacent files.)

A GitHub Actions workflow (`.github/workflows/ci.yml`) already codifies this same gate plus
`test:e2e` and `scan:secrets` — it is committed but **inert**: no remote exists yet during prep
(no CI provider runs it — `REQUIREMENTS.md` NG-3), so it will start running the first time this
repo is pushed to a real GitHub remote.

## Test against a deployed URL

`playwright.prod.config.ts` reuses the same `e2e/` specs as the local config but points at an
already-running deployment instead of booting a local dev server (no `webServer` block). It
defaults to the live rehearsal deploy:

```bash
cd prototype
npx playwright test --config=playwright.prod.config.ts
```

Point it at a different deployment (e.g. a preview URL) with `PLAYWRIGHT_BASE_URL`:

```bash
PLAYWRIGHT_BASE_URL=https://your-preview-url.vercel.app \
  npx playwright test --config=playwright.prod.config.ts
```

All 12 specs pass against the live rehearsal deploy as of 2026-08-03. Two documented differences
from the local suite (not defects): `/api/dev/reset-budget` intentionally 404s in production (a
`NODE_ENV` guard), and `localStorage` is per-origin and persists across runs against the same
deployment — safe to re-run repeatedly since every spec clears it in `beforeEach`.

## Environment

Copy `.env.example` to `.env.local` only if you intend to exercise a live provider mode later
(M5). Mode precedence: a per-provider `*_MODE` var wins; `MOCK_MODE` is the default for any
provider that doesn't set one; absent everything, mock. No `NEXT_PUBLIC_*` variable may ever
hold a key — enforced by an ESLint rule (`eslint.config.mjs`) and, from M2 onward, by a unit
test on `src/lib/config/env.ts`. Full contract: `PLAN.md` §4.6.

## Design tokens

`src/styles/tokens.css` is UX-SPEC §4 verbatim. The prototype ships **no webfonts** — the named
families (`Archivo Expanded`, `Inter`, `IBM Plex Mono`) stay first in each font stack but nothing
is fetched or self-hosted, so the app resolves to system fonts. This keeps "zero network calls"
literally true (NFR-2); the real native.builder entry loads the named families. See UX-SPEC
§4.2 for the full rationale.

## Manual checklist (demo-path only, per NG-4)

Exercised 2026-07-26 against the running dev server (`npm run demo`) and `e2e/a11y.spec.ts`
(kept as a real, running spec rather than a one-off script — see `npm run test:e2e`).

- [x] **Keyboard-only pass: reach every interactive control with `Tab`/`Enter`/`Space`, no
  mouse.** Verified by `e2e/a11y.spec.ts`'s "keyboard-only pass..." spec — real `Tab` key
  presses (not `.focus()`, which would only prove an element is focusable, not that the actual
  tab order reaches it): dashboard empty state → `+ New Job` → pick a fixture → `Save Job` →
  Job Detail (focus lands on its own `<h1>` with no click, per UX-SPEC §6) → `Draft Follow-up
  Email` → `Escape` closes the panel.
- [x] **`prefers-reduced-motion: reduce` collapses all transitions to 0.** Verified by
  `e2e/a11y.spec.ts`'s reduced-motion spec via `page.emulateMedia({ reducedMotion: "reduce" })`:
  `--duration-fast`/`--duration-normal`/`--duration-slow` (`src/styles/tokens.css`) all compute
  to a zero time value.
- [x] **Every state in UX-SPEC §5 is reachable in the running app — with one noted exception
  below, not silently checked off.**
  - 5.1 Empty — `e2e/demo.spec.ts` "dashboard loads and shows the genuine empty state"
  - 5.2 Processing (upload → transcribing → structuring → ready) — `e2e/demo.spec.ts` "full demo
    path..." and "real file upload..."
  - 5.3 Error, transcription-failed — `e2e/demo.spec.ts` "transcription-failed panel offers both
    Retry and Choose different file..."
  - 5.3 Error, malformed output — `e2e/demo.spec.ts` "a malformed AI response shows the error
    panel with a raw-output disclosure..."
  - 5.4 Success (toasts) — `e2e/demo.spec.ts` "full demo path..." exercises both the "Job saved."
    and "Copied to clipboard." toasts
  - **5.3b Warning — NOT reachable via the running app's current demo data, reported rather than
    checked off as if it were.** All four HVAC mock fixtures are deliberately fully grounded
    (asserted by `fixtures.test.ts`), so the mock structurer (`mockStructurer.ts`) never emits a
    `grounding_evidence`/`grounding_description` warning against real fixture data — only the
    malformed-output demo path exercises the post-validation checks, and that path is a schema
    failure (5.3), not a warning (5.3b). The rendering itself is verified correct at the
    component level (`ReportView.test.tsx`, `CaptureScreen.test.tsx` — both assert the
    per-finding "Unverified quote" badge and the report-level banner render from a `warnings`
    prop), but a user cannot currently *reach* this state by clicking through the live demo with
    the shipped fixture data. This is a deliberate property of the fixture data (grounded-by-design,
    not a bug), not a code defect.

## Project layout

Feature-organized per `PLAN.md` §4.3; files stay small (≤400 lines) and are grouped by
feature/domain, not by file type. See that section for the full target layout — fixtures,
providers, the report schema, and the eval harness are all in place as of M2–M4.
