# Voice-to-Ops — prototype

Throwaway Next.js prototype for the Voice-to-Ops AI Factory hackathon prep. See the repo root
`PLAN.md`, `REQUIREMENTS.md`, `design/UX-SPEC.md` and `design/AI-QUALITY.md` for the authoritative
spec — this README only covers running and verifying this directory.

**This is not the hackathon submission.** It exists to de-risk the schema, prompt, guardrails,
screens and secrets topology before the native.builder build week (Aug 3–10, 2026). See
`PLAN.md` §1 for the full framing.

## Status

Scaffold complete (PLAN.md milestones M0–M1): tooling, design tokens, and an app shell showing
the dashboard's genuine empty state. The mock pipeline, full screen set, eval harness and live
adapters are M2–M5 work and are not implemented yet.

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

| Script | What it does |
|---|---|
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build (also runs the TypeScript check) |
| `npm run start` | Serve a production build |
| `npm run lint` | ESLint (flat config), zero warnings required |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit/component tests |
| `npm run test:coverage` | Vitest with v8 coverage against the NFR-5 thresholds (`src/lib/**`, `src/features/jobs/**`, `src/features/report/**` — populated from M2 onward) |
| `npm run test:e2e` | Playwright smoke spec (installs browsers separately: `npx playwright install chromium`) |
| `npm run scan:secrets` | Repo-local secret scanner (PLAN.md §10) — no external service, no dependency |

**CI-equivalent gate** (no CI provider is configured — NG-3), run before any commit:

```bash
npm run lint && npm run typecheck && npm run test && npm run build
```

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

To be exercised once the full screen set lands (M3):

- [ ] Keyboard-only pass: reach every interactive control with `Tab`/`Enter`/`Space`, no mouse
- [ ] `prefers-reduced-motion: reduce` collapses all transitions to 0
- [ ] Every state in UX-SPEC §5 is reachable in the running app

## Project layout

Feature-organized per `PLAN.md` §4.3; files stay small (≤400 lines) and are grouped by
feature/domain, not by file type. See that section for the target full layout — most of it
(fixtures, providers, the report schema, eval harness) lands in later milestones.
