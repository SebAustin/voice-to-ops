# Requirements — AI Factory: Voice-to-Ops Workspace (Hackathon Prep)

## Context

Target event: **AI Factory — Native.builder Hackathon** (lablab.ai / NativelyAI, online, Aug 3–10 2026).
The actual competition entry MUST be built primarily inside **native.builder** during the Aug 3–10 window.
Everything produced now (this repo) is **pre-window preparation** — a disposable local prototype to validate
the workflow, plus a prep package that turns build week into pure execution.

Product concept: **Voice-to-Ops workspace**. Field service technicians / inspectors dictate site notes by
voice. Speechmatics transcribes. An open-model LLM via Featherless AI structures the transcript into a typed
report (summary, findings with severity, action items, parts/materials). A dashboard tracks jobs and open
actions. One-click follow-up email draft. Demo persona: HVAC inspector.

Two deliverables, both scoped in this repo:

- **(a) Local prototype** — `prototype/` (or repo root app) — Next.js + TypeScript, mock-first.
- **(b) Hackathon prep package** — `hackathon/` — planning docs only, no code.

---

## 1. Functional Requirements

### 1a. Local Prototype

- FR-1: Ingest a voice note as an audio file fixture (pre-recorded sample) and/or a pre-transcribed text
  fixture, selectable without any network call.
- FR-2: Provider adapter for **Speechmatics** (speech-to-text) with two modes:
  - `mock` — returns a canned/fixture transcript deterministically, no network, no key required.
  - `live` — calls the real Speechmatics API, configured only via environment variables.
- FR-3: Provider adapter for **Featherless AI** (OpenAI-compatible open-model inference) with the same
  `mock` / `live` mode split, used to convert a raw transcript into a **typed structured report**.
  **The authoritative contract is `design/AI-QUALITY.md` §1.2 (field rules) and §1.7 (Zod validator);**
  this list is a summary and must not diverge from it:
  - `reportVersion: "1.0"` (literal)
  - `summary: string`
  - `findings: { id; description; severity: "critical" | "major" | "minor"; category; evidence; location? }[]`
  - `actionItems: { id; description; dueWindow: "immediate" | "within_24h" | "within_7d" | "next_visit";
    relatedFindingIds: string[] }[]`
  - `materials: { item; quantity?; unit?; relatedFindingIds: string[] }[]`
  - `unclear: string[]`

  Rationale for the three-value severity enum, the required `evidence` span, the `unclear[]` array, and the
  removal of `actionItems[].owner` / `dueDate` is recorded in `design/AI-QUALITY.md` §1.1 — all four changes
  are anti-hallucination measures (no ungrounded owner names, no ungrounded date arithmetic, an explicit
  place for "I don't know", and a mechanically checkable grounding quote).
- FR-4: JSON schema (or equivalent runtime validator, e.g. Zod) enforced on the LLM output; invalid/malformed
  model output must be caught and surfaced as a visible error, never silently coerced or dropped.
- FR-5: A minimal dashboard view listing jobs (from fixture data) with their structured report and a count/list
  of open action items.
- FR-6: A job detail view showing transcript and structured report. Every field the schema defines must reach
  a screen: findings grouped by severity **with their `category` and verbatim `evidence` span**, action items
  **with their `dueWindow`**, materials, and the **`unclear[]`** list ("Not determined on this visit"). A
  schema field with no UI surface is a field the demo cannot show and nobody has an incentive to get right.
- FR-7: One-click "draft follow-up email" that renders a plain-text/HTML email body from the structured
  report. **The prototype's email is always the deterministic template** (`design/AI-QUALITY.md` §2.5) —
  no LLM call, no network, unit-testable as a pure function. No real email sending required. The optional
  LLM "polish" pass described in AI-QUALITY §2.5 is **explicitly out of scope for the prototype** and is a
  build-week experiment only: it is not implemented here and no `EMAIL_POLISH` flag exists in the prototype's
  env contract.
- FR-8: A single command runs the full pipeline end-to-end in mock mode with zero configuration: fixture
  audio/text → mock transcript → mock structured report → dashboard/detail render.
- FR-9: Mode switching (mock vs live) must be driven by environment variables only (e.g.
  `SPEECHMATICS_MODE`, `FEATHERLESS_MODE`, plus `*_API_KEY` when live) — no code changes required to switch.
- FR-10: At least 2–3 realistic fixture scenarios (e.g. HVAC inspection with a critical finding, a routine
  inspection with no issues, a job with multiple action items) to stress-test prompt/schema robustness.

### 1b. Hackathon Prep Package (`hackathon/`)

- FR-11: `BRIEF.md` — problem statement, target user, value proposition, the one meaningful end-to-end
  workflow to demo, scope for the hackathon build (in/out).
- FR-12: `NATIVE-BUILDER-PLAYBOOK.md` — a step-by-step build plan for native.builder that maps **every
  capability validated in the prototype** (FR-1 through FR-7) to a concrete native.builder build step/screen/
  integration, in an order executable within the window.
- FR-13: `INTEGRATIONS.md` — every external API/tool the submission will use (Speechmatics, Featherless AI,
  native.builder, hosting/deploy target), what each is used for, required credentials/scopes, and where promo
  codes get applied.
- FR-14: `TIMELINE.md` — hour/day-level plan across Aug 3–10 covering setup, build, integration, demo video
  recording, submission, with buffer/slack time.
- FR-15: `DEMO-SCRIPT.md` — ≤3-minute demo video script/shot list covering problem, target user, live
  end-to-end workflow walkthrough, and native.builder usage callout.
- FR-16: `SUBMISSION-CHECKLIST.md` — a checklist enumerating every required submission artifact from the
  hackathon rules (public URL, demo video, problem description, target user, native.builder usage explanation,
  external APIs/tools list, eligibility statement that build happened primarily in-window inside
  native.builder) with a checkbox per item.

---

## 2. Non-Functional Requirements

- NFR-1 (Stack): Prototype uses Next.js + TypeScript. Follow repo-owned tooling only (no ad-hoc remote script
  execution in hooks/CI).
- NFR-2 (Mock-first): No external network call is required to run, build, lint, or test the prototype.
- NFR-3 (No secrets in repo): No API keys, tokens, or promo codes committed anywhere. Live mode reads secrets
  from environment variables / `.env.local` (gitignored) only.
- NFR-4 (Quality bar): `lint`, `typecheck`, `test`, and `build` all pass cleanly on the prototype.
- NFR-5 (Test coverage): Provider adapters (mock mode), schema validation, and report-rendering logic have
  automated unit tests. Target ≥80% coverage per house testing standard, enforced (not merely reported) over
  these globs: `src/lib/**`, `src/features/jobs/**`, `src/features/report/**`. E2E/visual regression beyond a
  single smoke test is explicitly out of scope for this throwaway prototype (see Non-Goals).
- NFR-6 (Small files, feature-organized): Source organized by feature (e.g. `transcription/`, `report/`,
  `dashboard/`), files ≤800 lines, functions ≤50 lines, per house coding style.
- NFR-7 (Determinism): Mock mode outputs must be deterministic (same fixture in → same structured output out)
  so the demo path is reliably repeatable.
- NFR-8 (Documentation is plain Markdown): All `hackathon/` docs are Markdown, no build step, readable
  standalone by a judge or teammate without running any code.
- NFR-9 (No spend, no deploy): Nothing in this prep phase incurs cost or is deployed to a public host. All
  provider calls stay in mock mode until the hackathon window.

---

## 3. Non-Goals (Explicit Out of Scope)

- NG-1: **No authentication/authorization** in the prototype.
- NG-2: **No real persistence** — fixtures/in-memory only, no database.
- NG-3: **No deployment** of the prototype to any public URL.
- NG-4: **No production polish** — accessibility/perf/visual-design bar from house web rules does NOT apply to
  this throwaway prototype; it exists to validate workflow/prompts/schemas only.
- NG-5: **No real email sending** — the "follow-up email" feature only drafts/renders content, and only from
  the deterministic template (see FR-7).
- NG-6: **Prototype code is never the submission** and is never ported wholesale into native.builder; it is a
  reference/blueprint only.
- NG-7: **No spend during prep** — no paid API usage, no paid infra, promo codes not to be redeemed until the
  hackathon window (codes are TBA at time of writing).
- NG-8: The `hackathon/` package is planning documentation only — **no application code** lives there.
- NG-9: No work performed here counts toward "built during the window" — everything in this repo is
  pre-window prep and must not be presented as, or mistaken for, the competition entry.

---

## 4. Constraints

- C-1 (Eligibility): The actual hackathon submission must be built **primarily with native.builder**, **during
  Aug 3–10, 2026**. Nothing built before that window is eligible as the entry — this repo's prototype exists
  solely to de-risk build week, not to be submitted.
- C-2 (Credentials): No Speechmatics or Featherless AI API keys exist yet; promo codes are marked "TBA" by the
  organizers. All integration work must be mock-first, keys/codes added only via env config once available.
- C-3 (Team size): Solo participant — plans, timeline, and scope must be sized for one person working within
  one week, part-time-compatible.
- C-4 (Budget): $0 spend during prep. During the hackathon itself, spend is capped at the partner credits
  ($50 Speechmatics, $25 Featherless) unless the user explicitly decides otherwise — the one anticipated
  exception being the optional $20 native.builder Builder plan, decided **before** Aug 3 (ASSUMPTIONS A-14)
  rather than improvised mid-build.
- C-5 (Required submission artifacts, per hackathon rules): public deployed URL, ≥1 meaningful end-to-end
  workflow (not a landing page), ≤3-minute demo video, problem description, defined target user, explanation of
  native.builder usage, list of external APIs/tools.
- C-6 (Judging criteria to design toward): Application of Technology, Presentation, Business Value,
  Originality — the prep package should visibly set up the submission to score on all four.
- C-7 (Repo): Local git repo, currently empty/fresh — establish clean structure from the first commit.

---

## 5. Success Criteria (Measurable)

1. **One-command mock demo**: `<pkg-manager> run demo` (or equivalent single documented command) runs the
   full pipeline in mock mode end-to-end — fixture in, structured report + dashboard render out — with zero
   env configuration and zero network calls.
2. **Green pipeline**: `lint`, `typecheck`, `test`, and `build` all exit 0 on the prototype.
3. **Schema enforcement verified by test**: at least one automated test asserts that malformed/invalid LLM
   output is rejected/flagged rather than silently accepted.
4. **≥3 fixture scenarios** exist and each renders a distinct, plausible structured report (verifiable by
   reading fixture files and running the demo command against each).
5. **Live-mode is a config flip, not a code change**: switching `SPEECHMATICS_MODE=live` /
   `FEATHERLESS_MODE=live` plus an API key env var routes to the real adapters without touching source files
   (verifiable by code review of the adapter switch logic).
6. **Playbook completeness**: `NATIVE-BUILDER-PLAYBOOK.md` contains an explicit mapping table/list where every
   FR-1..FR-7 prototype capability has a corresponding native.builder build step — zero prototype capabilities
   left unmapped.
7. **Checklist completeness**: `SUBMISSION-CHECKLIST.md` contains one checkbox item per required artifact
   listed in Constraint C-5, plus an explicit eligibility line confirming the entry (not this repo) is what
   gets submitted.
8. **No committed secrets**: repo-wide search for API keys/tokens/promo codes returns nothing; `.env*` files
   with real values are gitignored.
9. **Eligibility statement present and correct**: `hackathon/BRIEF.md` and `SUBMISSION-CHECKLIST.md` explicitly
   state that this repo/prototype is prep only, is never presented as the submission, and that the real entry
   is built in native.builder during Aug 3–10, 2026.
10. **Timeline covers the full window**: `TIMELINE.md` allocates time across all days Aug 3–10, including
    explicit slots for demo recording and final submission, with at least one buffer/slack block.
11. **Zero spend / zero deploy verified**: no deployment config or hosting credentials are present in the repo;
    `ASSUMPTIONS.md` **A-12** records the explicit mock-mode / zero-spend / zero-deploy attestation for the
    prep phase.

---

## 6. Open Risks & Unknowns

- R-1: Speechmatics/Featherless promo codes are TBA — redemption process, code expiry, and rate limits are
  unknown until closer to/during the window.
- R-2: native.builder's actual capabilities (custom code injection, third-party API call support, auth,
  hosting model) are not yet confirmed first-hand — the playbook is written from public docs/assumptions and
  may need adjustment on Day 1 of the window.
- R-3: Open-model choice on Featherless (which specific model) affects structured-output reliability; prototype
  mock mode can't validate real model JSON-mode behavior — first live test should happen early in the window,
  not on demo day.
- R-4: Audio fixture realism — synthetic/short fixtures may not represent real noisy field-recorded audio;
  Speechmatics accuracy on real audio is unvalidated until live testing in-window (ASSUMPTIONS A-13 records
  the decision to record and transcribe the audio fixtures on Aug 3, not during prep, and why).
- R-5: Solo-participant time risk — one week part-time may be tight for build + integration + polish + video;
  timeline must be conservative and cut scope (not quality) if behind.
- R-6: Judging emphasizes "Business Value" and "Originality" — competitive landscape of other voice-to-ops-style
  entries at the same hackathon is unknown.

---

## Changelog

- **2026-07-25 — FR-3 reconciled with `design/AI-QUALITY.md` §1.1.** Severity enum narrowed from
  `low|medium|high|critical` to `critical|major|minor`; `actionItems[].owner` removed;
  `actionItems[].dueDate` replaced by the `dueWindow` enum; `findings[].evidence` (required verbatim
  transcript span), `findings[].category`, ids, and `unclear[]` added. Rationale: every change removes a
  surface where the model could invent ungrounded content (a person's name, an absolute date, a finding with
  nothing behind it) and makes grounding mechanically checkable; three severities also map to three real
  dispatch behaviours and grade reproducibly. `design/AI-QUALITY.md` §1.2/§1.7 is now the single authoritative
  schema — decided in `PLAN.md` ADR-0.
- **2026-07-25 (r2) — scope tightened after plan review.** FR-7: the `EMAIL_POLISH` LLM pass is **removed from
  the prototype** and reclassified as a build-week-only experiment — it had been configured and baselined but
  never given a route or a milestone, i.e. a flag with no implementation behind it. FR-6 now names the schema
  fields that must actually reach a screen (`category`, `evidence`, `dueWindow`, `unclear[]`) after review
  found four fields with no UI surface — `design/UX-SPEC.md` §3 Screen 3 and §7 were updated to match. NFR-5
  names the exact enforced coverage globs instead of an unenforceable prose list. C-4 records the one
  anticipated in-window spend exception ($20 native.builder plan) so it is a decision, not a surprise. SC-11
  now points at the specific attestation (`ASSUMPTIONS.md` A-12) that satisfies it.
