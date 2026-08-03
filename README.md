# Voice-to-Ops — AI Factory / native.builder hackathon prep

This repo is **pre-hackathon preparation**, not the hackathon entry. It exists to de-risk a
one-week solo build (Aug 3–10, 2026) by settling, in advance, everything that is expensive to get
wrong on the day: the data schema the model must emit, the prompt, the guardrails around a
mid-size open model's output, the screens, the secrets topology, and the failure copy.

## The event and the product

**AI Factory — Native.builder Hackathon** (lablab.ai × NativelyAI), online, Aug 3–10 2026. The
actual submission must be built **primarily inside native.builder**, **during that window** —
nothing built before Aug 3 is eligible as the entry.

**Voice-to-Ops**: a field-service technician dictates a site note instead of filling in a form.
Speechmatics transcribes it; an open model on Featherless AI converts the transcript into a
validated typed report (summary, findings with severity/category/evidence, action items with a
due window, materials, an explicit "things we couldn't determine" list); a dashboard shows jobs
and open actions; one click drafts a follow-up email. Demo persona: HVAC inspector.

## Why a prototype that isn't the entry

Eligibility requires the real build to happen inside native.builder during the window, so anything
built now can't be submitted. The prep strategy is to spend the time *before* the window on the
parts that are hard to improvise under a clock and easy to get wrong quietly: does the schema
survive a real 70B-class model's failure modes, does the guardrail chain actually catch bad output
(proven with deliberately mutated payloads, not just "it passed once"), does the demo have a
zero-network fallback if a provider key never arrives. `prototype/` is a throwaway Next.js app —
disposable, never ported wholesale into native.builder — that answers those questions for real
before build week starts. Its two Next.js route handlers are written to map 1:1 onto the two
Supabase Edge Functions the real entry will use, so it is an honest rehearsal of the build-week
architecture, not a toy. `hackathon/` is the resulting playbook: six planning docs a judge or a
tired solo builder can read standalone, aimed at turning build week into execution rather than
design.

## Directory map

| Path | What it is |
|---|---|
| `PLAN.md` | The authoritative plan: architecture, milestones, ADR-0 (the structuring contract), the secrets ladder for build week, risks, and the round-by-round revision log. Start here for *why* things are the way they are. |
| `REQUIREMENTS.md` | Functional/non-functional requirements, non-goals, constraints, and measurable success criteria for both deliverables. |
| `ASSUMPTIONS.md` | Every assumption made without a live credential or a running build, each with its override condition (credential-scope preflight table, mock-mode attestation, plan-tier decision, etc.). |
| `SECURITY.md` | STRIDE threat model, code/dependency review, findings with severity and remediation status, and the build-week security checklist. |
| `DEPLOYMENT-CONTEXT.md` | What's actually verified about the two runtimes this product touches: the local prototype and native.builder (capabilities, secrets model, publishing, credits). |
| `design/UX-SPEC.md` | Screens, states, wireframes, design tokens, accessibility — the visual/interaction contract. |
| `design/AI-QUALITY.md` | The structuring contract itself: schema, prompt, guardrails, eval fixtures, acceptance gates. This is the single authoritative source for the report schema (`PLAN.md` ADR-0). |
| `prototype/` | The throwaway Next.js blueprint — mock-first, fully tested (see its own `README.md` for how to run and verify it). |
| `hackathon/` | The 6-file build-week prep package (`REQUIREMENTS.md` FR-11..FR-16): `BRIEF.md`, `NATIVE-BUILDER-PLAYBOOK.md`, `INTEGRATIONS.md`, `TIMELINE.md`, `DEMO-SCRIPT.md`, `SUBMISSION-CHECKLIST.md`. Planning docs only, no code. |
| `launch/` | Draft, human-gated launch copy (`SOCIAL.md`, `SUBMISSION-COPY.md`) for *after* the real entry is submitted — not part of the prep deliverables, not posted or submitted by anything in this pipeline. |
| `ACCEPTANCE.md` | The engagement's own acceptance record — success-criteria pass/fail table, quality evidence, and what's built vs. deferred vs. next, verified by execution rather than by reading. |
| `ARCHITECTURE.md` | System design and data flow for the prototype (this file's companion). |
| `RUNBOOK.md` | Operational how-to: run the demo, run the gate, run evals, flip to live mode, troubleshoot. |

## How the pieces relate

```
REQUIREMENTS / ASSUMPTIONS / SECURITY / DEPLOYMENT-CONTEXT   (constraints, facts, risk)
                         │
                         ▼
      design/UX-SPEC.md + design/AI-QUALITY.md                (the contract: screens + schema/prompt/guardrails)
                         │
                         ▼
         PLAN.md                                              (the decisions: ADR-0, architecture, milestones)
                         │
                         ▼
         prototype/                                           (the blueprint: mock-first, tested, verified)
                         │
                         ▼
         hackathon/                                            (the playbook: maps prototype capabilities → native.builder build steps)
                         │
                         ▼
   native.builder entry, built Aug 3–10, 2026                  (the actual submission — not in this repo)
```

`PLAN.md`'s "Precedence rule" governs the specs above it: where two companion docs disagree,
`PLAN.md` records the decision and the losing option is edited out of the other doc in the same
revision — so at any point in time, the specs agree with each other and with `PLAN.md`.

## Quickstart

```bash
cd prototype
npm install
npm run demo
```

Open <http://localhost:3000>. No `.env.local`, no API key, no network call — mock mode is the
default. In the running app: **+ New Job** → pick a fixture → **Save** to see the full
transcribe → structure → report → email loop. See `prototype/README.md` for the full script
inventory (`lint`, `typecheck`, `test`, `test:coverage`, `test:e2e`, `eval`, `scan:secrets`,
`check`) and `RUNBOOK.md` for day-to-day operation.

## Build-week entry point

Day 1 of the actual build starts at `hackathon/TIMELINE.md` → **Day 1 — Aug 3**, which opens with
the 90-minute Day-1 verification pass (`PLAN.md` §5.3, V1–V6) before any native.builder prompting
begins.

## Status

**Done, verified, as of this writing:**

- Prototype milestones M0–M5 (scaffold, mock pipeline, full screen set, eval harness, live
  adapters code-complete) — see `prototype/README.md` for the milestone-by-milestone breakdown.
- 307 unit/component tests (Vitest, 31 files) and 12 Playwright E2E specs, all passing.
- Coverage over the NFR-5-named globs (`src/lib/**`, `src/features/jobs/**`,
  `src/features/report/**`): 93% statements / 84% branches / 90% functions / 95% lines — above the
  enforced 80% threshold.
- `npm run eval` — all Gate A (blocking) and Gate B (target) checks pass in mock mode, with the
  grader itself validated against 8 deliberately mutated payloads (not just `produced === gold`).
- `hackathon/`'s 6 planning docs, cross-referenced against `PLAN.md`/`REQUIREMENTS.md`, security
  findings remediated (`SECURITY.md`), zero committed secrets (`npm run scan:secrets` clean).

**Deferred to build week (by design, not oversight):**

- Any live call to Speechmatics or Featherless — no API keys exist pre-window; both live adapters
  are code-complete but exercised only against a mocked `fetch` (`PLAN.md` M5).
- Recording and transcribing the four audio fixtures (`ASSUMPTIONS.md` A-13) — requires the user's
  own voice and a Speechmatics key, both unavailable pre-window.
- The native.builder capability unknowns (audio recording, CORS, Supabase Edge Function reachability,
  publish scope) — `PLAN.md` §5.3's V1–V6 checks, timeboxed to Aug 3 morning.
- The LLM email-polish pass — explicitly out of scope for the prototype (`REQUIREMENTS.md` FR-7);
  a build-week experiment only, with no route, no flag, and no baseline in the prototype.
- A 40-sample latency run (for a defensible p95) — the prep-phase suite is n=12 (4 fixtures × 3
  runs), enough for p50 and observed max, not p95.
