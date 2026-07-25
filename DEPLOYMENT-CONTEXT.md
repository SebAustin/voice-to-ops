# Deployment Context — Voice-to-Ops

Captures the deployment/runtime context for the two environments this project will pass
through: a throwaway local prototype now, and the real native.builder build during the
hackathon window (Aug 3–10, 2026).

Legend: **VERIFIED** = confirmed by fetching official docs/source content in this session.
**ASSUMED** = reasonable inference, not confirmed. **OPEN QUESTION** = must verify during
build week, do not assume.

> **Reconciled 2026-07-25 with `PLAN.md` §2 (probe log) and §4.6 (env contract).** Two things
> in §1.2 were stale and have been corrected here: the `FEATHERLESS_MODEL` default (was the
> 8B — an 8B will not hold the `AI-QUALITY.md` schema) and the single-`MOCK_MODE` switch (FR-9
> requires per-provider mode vars). `PLAN.md` §4.6 is the authoritative env contract; this
> section now matches it.

---

## 1. Environment A — Local Prototype (now, pre-hackathon)

Purpose: throwaway Next.js app to validate the product flow (voice note → transcript →
structured report → action items → email draft) before the team touches native.builder at
all. Not deployed anywhere; runs on a developer machine only.

### 1.1 Runtime

- Node.js + Next.js dev server (`next dev`), local only. Next.js pinned to `^16.2.11`
  (Active LTS as of the July 2026 security release; see `PLAN.md` P8).
- **No hosting/deploy target for this phase.** No Vercel, no Docker, no public URL. This is
  explicitly out of scope until the native.builder build week — do not provision or deploy it.
- Working directory has a space in its path (`AI Factory`) — any local scripts/tooling must
  quote paths.

### 1.2 Env-var contract (`.env.example` shape)

No real keys exist yet (partner promo codes are TBA — see §3). The prototype must run fully
in mock mode with this env file present but unpopulated:

```bash
# --- Provider mode ---
# Global default. When true, both Speechmatics and Featherless calls are served by local
# mocks/fixtures. Per-provider vars below OVERRIDE this; absent everything, mock wins.
MOCK_MODE=true

# --- Speechmatics (speech-to-text) ---
SPEECHMATICS_MODE=                 # mock | live — overrides MOCK_MODE for this provider
SPEECHMATICS_API_KEY=              # required only when the effective mode is live
SPEECHMATICS_API_URL=https://asr.api.speechmatics.com/v2

# --- Featherless (OpenAI-compatible open-model inference) ---
FEATHERLESS_MODE=                  # mock | live — overrides MOCK_MODE for this provider
FEATHERLESS_API_KEY=
FEATHERLESS_API_URL=https://api.featherless.ai/v1
# Verified present in the public model catalogue (PLAN.md P1). Do NOT downgrade to an 8B:
# it will not hold the AI-QUALITY.md schema reliably. Pre-agreed fallback: Qwen/Qwen3-32B.
FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct

# --- Guards ---
# Hard cap on model calls per dev session — protects the $25 Featherless credit from a
# render loop. A single structuring request costs at most 2 calls (initial + one repair).
MAX_LLM_CALLS_PER_SESSION=25

# --- App ---
NEXT_PUBLIC_APP_NAME=Voice-to-Ops
NODE_ENV=development
```

Rules:
- `.env.example` is committed with empty/placeholder values only; `.env.local` (gitignored)
  holds any real values later and is never committed.
- **No `NEXT_PUBLIC_*` variable ever holds a key.** Keys are read server-side only.
- Mode precedence is exactly: per-provider var → `MOCK_MODE` → mock. Parsed and validated
  once by `src/lib/config/env.ts`, which fails fast with a readable message (e.g.
  "FEATHERLESS_MODE=live requires FEATHERLESS_API_KEY").
- All provider calls go through a thin adapter behind an interface, with the mode read in
  exactly one place (`src/lib/providers/factory.ts`) so swapping mock ↔ real is a config flip,
  not scattered `if` checks (FR-9, SC-5).
- **No `EMAIL_POLISH` var in the prototype.** The optional LLM email-polish pass
  (`AI-QUALITY.md` §2.5) is a build-week experiment only and is not implemented locally; the
  follow-up email is always the deterministic template (`PLAN.md` §1.1).

### 1.3 Mock-mode substitution

- **Speechmatics mock**: a small set of canned audio-note transcripts (fixture JSON/text)
  keyed by a mock "uploaded file" id or by picking from a short list in a dev-only UI. No
  actual audio decoding required for the prototype; a fake upload control is enough to
  exercise the UI flow.
- **Featherless mock**: returns the fixture's `gold` report **byte-identically**, with no
  transformation. It must *not* attempt rule-based extraction — a mock that "sort of"
  structures text gives false confidence and diverges from the gold the evals grade against
  (`AI-QUALITY.md` §4.5). For an unknown transcript it returns a fixed `no-match` report and
  logs `[MOCK] no fixture matched`.
- Both adapters log clearly (`[MOCK] Speechmatics call skipped`, etc.) so it is obvious
  during the local demo that no real API traffic is happening.
- This lets the whole pipeline (upload → transcript → structured report → dashboard → email
  draft) be built and demoed locally with zero external dependencies and zero cost.
- **Caveat, stated so nobody forgets it:** because mock output *is* the gold, every eval gate
  passes trivially in mock mode. A mock-mode green run says nothing about model quality — see
  `PLAN.md` RK-6 and the mutant-based grader validation in M4.

### 1.4 Explicitly out of scope for this phase

- No hosting, no CI/CD, no containerization, no public URL.
- No real provider credentials — do not request or wire in keys yet since promo codes are TBA.

---

## 2. Environment B — native.builder (hackathon build week, Aug 3–10, 2026)

Source: fetched directly from `docs-builder.nativelyai.com` (Mintlify docs, `.md` endpoints)
in this session, plus one official lablab.ai community tutorial (`community-content` repo,
`native-builder-getting-started.mdx`) for supplementary UI-level detail not present in the
formal docs. Docs pages that returned 404 (`features/environment-variables`,
`features/integrations`, `features/secrets`, `features/api`, `features/database`,
`features/storage`) are noted as such — do not assume those topics don't exist, just that
there's no standalone published page for them yet.

### 2.1 What native.builder is — VERIFIED

- A "software factory": chat-driven AI agents (**Product Architect**, **Builder agent**,
  **Task Planner**, **Feedback**, and per the tutorial also a **Deck Creator**) that plan and
  write code inside one workspace, with live preview and one-click publish to a public URL.
- Output is **Vite + React web apps** only. FAQ explicitly states: "Native mobile apps and
  backend-only services are outside the current scope" and the tutorial FAQ adds it "does not
  currently support native mobile apps, Python-based apps (Streamlit, Flask), or standalone
  backend services."
- New projects start with Product Architect (scoping → PRD saved to `prd/overview.md`), then
  hand off to Builder agent to generate code, then **Publish** deploys to
  `<project>.nativelyai.app` (custom domains available Builder plan and above).
- Publishing does **not** consume credits; chat/generation does.

### 2.2 Project creation & preview — VERIFIED

- Sign in at `beta.nativelyai.com`, describe the app in a prompt box, agents build it with a
  live preview panel; a file explorer/Code tab shows real generated source
  (`App.tsx`, `main.tsx`, `index.css` per the tutorial's example project).
- Version history/snapshots exist; revert is a paid-plan feature (Free plan lacks version
  revert per the plan comparison table).

### 2.3 Secrets / API keys — PARTIALLY VERIFIED, IMPORTANT GAP

- **VERIFIED**: There is a documented **"BYOK providers"** feature (Settings → Integrations)
  for connecting your **own key to a chat/LLM provider** — OpenRouter, AI/ML API, or
  Fireworks AI — to unlock additional chat models used **by the Builder's own AI agents**.
  This is about paying-your-own-way for the *agent's* model, not a general secrets vault for
  the *app you're building* to call arbitrary third-party REST APIs.
- **VERIFIED (via community tutorial, not formal docs)**: the sidebar has a broader
  **Integrations** panel beyond BYOK, and at tutorial publish time it listed **Supabase
  (database)**, **AI/ML API**, **OpenRouter (bring your own LLM key)**, and **GitHub (repo
  sync)** as the available integrations. No generic "connect any REST API + store a server-side
  secret" integration is documented anywhere we found.
- **VERIFIED (Supabase side, `PLAN.md` P9)**: Supabase Edge Functions are server-side Deno with
  a first-class secret store (`supabase secrets set`, read via env in the function) and control
  their own CORS response headers. Legacy `anon`/`service_role` keys are deprecated end-2026 in
  favour of `sb_publishable_…` / `sb_secret_…`; only the publishable key may reach a browser.
  **This is why the Supabase-integration Edge-Function proxy is the primary secrets strategy in
  `PLAN.md` §5.1** — it is the one confirmed integration that also happens to solve both the
  key-exposure and the CORS problem in a single move.
- **VERIFIED (Speechmatics side, `PLAN.md` P5)**: Speechmatics officially supports
  **short-lived JWT temporary keys** minted server-side from the long-lived API key
  (`ttl` 60–3600 s) precisely so browser clients never hold the real key. Documented for the
  *realtime WebSocket* path; whether batch `/v2/jobs` accepts a JWT is **OPEN QUESTION V2**.
  Featherless has **no** equivalent browser-auth mechanism that we could find — so Featherless
  must be proxied even if Speechmatics need not be.
- **OPEN QUESTION**: How (or whether) a native.builder-generated app can store an arbitrary
  third-party API key server-side and call it without exposing the key in client-side bundle
  code. The formal docs have no page for `environment-variables`, `secrets`, or `api` (all
  404'd). Since output apps are Vite+React (client-rendered) and the FAQ says backend-only
  services are out of scope, there is a real risk that any non-BYOK third-party API call has to
  be made **from the browser**, which would expose the key client-side and likely hit **CORS**.
  **Must verify during build week** — `PLAN.md` §5.3 V1–V3, with the Discord
  (`discord.gg/uP2TQVtkRj`) as the escalation channel.

### 2.4 Audio upload/recording — UNVERIFIED / OPEN QUESTION

- No docs page or tutorial content found describing native audio recording or file-upload
  capability, in-browser `MediaRecorder` support, or any audio-specific component library.
  Not confirmed present or absent.
- **OPEN QUESTION**: Whether the Builder agent can reliably generate a working in-browser audio
  recorder (`getUserMedia`/`MediaRecorder`) inside the generated Vite+React app, and whether a
  plain `<input type="file" accept="audio/*">` upload path works cleanly as a fallback. Test
  early in build week (`PLAN.md` §5.3 V4) — this is a critical-path capability, and the UX spec
  already makes upload the guaranteed path and recording progressive enhancement.

### 2.5 External API calls (Speechmatics, Featherless) — OPEN QUESTION

- Speechmatics batch transcription and Featherless chat completions are both standard REST
  APIs designed to be called server-side (Speechmatics is a submit → poll → fetch job flow;
  Featherless is OpenAI-compatible, called with a bearer token that should not sit in client JS).
- Given §2.3's findings, the working assumption is: **treat native.builder apps as client-only**
  for planning purposes, route both providers through Supabase Edge Functions (`PLAN.md` §5.1),
  and confirm on Day 1. If no proxy mechanism exists, `PLAN.md` §5.2 defines the ranked fallback
  ladder (Speechmatics JWT → direct browser call with an explicitly-exposed, promo-funded,
  rotated-after-judging key → pre-computed pipeline), so no single failure can sink the demo.

### 2.6 Data storage / auth — PARTIALLY VERIFIED

- **VERIFIED**: Supabase is a documented Integration (per tutorial) usable for persistence,
  e.g. "Add Supabase persistence so tasks survive page reloads" — Builder agent generates
  schema + client setup; requires a Supabase project URL + publishable key supplied by the user.
- No dedicated native.builder auth feature found in the fetched docs (login/session handling
  would presumably ride on whatever Supabase Auth or a hand-rolled solution the Builder agent
  generates). **OPEN QUESTION** for the dashboard's "who can see this" needs, if any.

### 2.7 Publishing to a public URL — VERIFIED

- Settings → Publish (or toolbar Publish button) → production build → deploy → live URL at
  `<project>.nativelyai.app`. Custom domain requires Builder plan or above and a published app
  first (DNS CNAME/TXT for subdomains, A/AAAA/TXT for apex; up to 48h propagation).
- Free plan published apps carry required Natively branding; Builder+ can remove it.
- Unpublish is available and reversible (code/project stays intact).
- Publishing itself never consumes AI credits — only chat/generation turns do.

### 2.8 Credits — VERIFIED

- Free plan: 50 one-time credits, **1 project**, 2 workspace members, standard models only, rate
  limits 80 msgs/hr and 400/day. No monthly renewal.
- Paid tiers (Builder $20/mo/100cr, Pro $50/mo/400cr, Business $200/mo/2000cr, Scale
  $700/mo/10000cr) add more projects/members/premium models/custom domains/staged deploys.
- Tutorial notes a full small app (PRD + build) used under 10 credits on a standard model —
  useful signal that iterative prompting during the hackathon should be affordable within Free
  tier, but premium models and heavy iteration could burn through 50 credits fast; plan
  prompts deliberately (see native.builder's own "Prompting best practices" doc: build
  incrementally, one fix per prompt, use Product Architect before Builder to avoid rework).
- **Consequence of the 1-project Free limit**: there is no free "scratch project" for Day-1
  capability tests — verification prompts consume the same project and the same 50 credits as
  the entry. `PLAN.md` §5.3 therefore runs V1–V4 inside the real entry project and carries an
  explicit credit budget; the $20 Builder plan is an explicit pre-Aug-3 decision, not an
  in-flight surprise.

### 2.9 What we could NOT verify

- Pages that 404'd and therefore have no standalone doc: environment variables, general
  integrations reference (beyond what the tutorial happened to show), secrets, generic API
  access, database, storage. Their absence as a *page* does not confirm the *feature* is
  absent — but it does mean we have no authoritative source to plan against, and must confirm
  hands-on in week one of the hackathon before committing to an architecture that assumes
  server-side secret storage exists.

---

## 3. Partner credits — activation notes

- Per the brief: Speechmatics ($50 credit) and Featherless ($25 credit) partner promo codes
  are **TBA** — not yet issued as of this writing (2026-07-25).
- **ASSUMED** activation path, to confirm once codes arrive: codes are typically redeemed
  directly on each partner's own signup/billing page (Speechmatics portal for STT credit,
  Featherless account/billing page for inference credit) — **not** inside native.builder
  itself, since native.builder's own BYOK feature is scoped to LLM chat providers
  (OpenRouter/AI-ML-API/Fireworks) and doesn't list Speechmatics or Featherless as connectable
  providers in anything we found.
- Action item for build week: watch the hackathon's official comms (lablab.ai event page /
  Discord) for the actual promo code delivery mechanism and redeem before wiring real keys
  into either the local prototype or the native.builder project.
- Track credit usage on both platforms once activated — real (non-mock) calls during build
  week can exhaust the $25 Featherless and $50 Speechmatics allotments quickly if testing
  loops aren't rate-limited (e.g., don't re-transcribe the same test file on every UI tweak;
  cache transcripts, or fall back to mock mode for UI-only iteration and switch to live only
  for the final integration checkpoints). Note the actual arithmetic is reassuring on the
  Featherless side — ~$0.0015 per structuring call means the $25 credit is ~16,000 calls
  (`AI-QUALITY.md` §5.3) — so the real exposure is a runaway loop, not normal testing.

---

## 4. Risk list

| # | Risk | Likely impact | Mitigation / fallback |
|---|------|----------------|------------------------|
| 1 | native.builder apps are client-only (Vite+React, "backend-only services out of scope" per FAQ); no confirmed way to keep `SPEECHMATICS_API_KEY`/`FEATHERLESS_API_KEY` server-side | API keys exposed in shipped JS bundle | Supabase Edge Function proxy is the primary design (`PLAN.md` §5.1), verified Day 1 (V1). If none exists: Speechmatics temporary JWT where possible; otherwise a promo-funded, narrowest-scope key, rotated immediately after judging, with the exposure written down in `INTEGRATIONS.md` — never presented as the production design |
| 2 | Speechmatics/Featherless APIs may reject direct browser-origin calls (CORS) | Transcription/inference calls fail silently or with opaque network errors | Test a bare `fetch()` from a published preview origin on Day 1 (V3). Edge Functions set their own CORS headers, which is why the proxy solves this too |
| 3 | No confirmed in-browser audio recording capability in native.builder-generated apps | Can't capture voice notes directly from mic | Fall back to file upload (`<input type="file" accept="audio/*">`), which sidesteps `MediaRecorder` entirely. The UX spec already makes upload the guaranteed path (V4) |
| 4 | Partner credit exhaustion ($25 Featherless / $50 Speechmatics) during iterative build-week testing | Runs out of real-API testing budget before demo/judging | Default to mock mode for all UI/UX iteration; reserve real API calls for scripted integration checkpoints and the final rehearsal; per-session call cap in code; never resubmit a Speechmatics job that is already running — resume polling it |
| 5 | native.builder Free-tier limits (50 one-time credits, **1 project**, 80 msgs/hr, 400/day) throttle the build *or* leave no room for capability tests | Lost building time; Day-1 verification competing with build for the same credits | Decide the plan tier **before** Aug 3 (`PLAN.md` §5.3 pre-condition); run V1–V4 inside the real project with a written credit budget; front-load cheap Product-Architect scoping and batch Builder prompts |
| 6 | Promo codes TBA — unknown redemption flow/timing | Team may be blocked waiting on codes right at event start | Have the mock-mode prototype fully functional so early build-week hours aren't blocked on external credit activation |
| 7 | No documented native.builder auth/session feature | Dashboard/report data may be effectively public once published | Out of scope for this product (NG-1); if access control matters for the demo, evaluate Supabase Auth via the confirmed Supabase integration rather than assuming a built-in mechanism |

---

## 5. Summary of what to verify first during build week (Aug 3)

Sequenced, timeboxed and each with a written fallback in `PLAN.md` §5.3 (V1–V6):

1. Can a native.builder app call a Supabase Edge Function (server-side secret + own CORS)? (V1)
2. Does Speechmatics batch `/v2/jobs` accept a temporary JWT, or only the long-lived key —
   and is there a job-cancel/delete endpoint so an abandoned job doesn't burn credit? (V2)
3. Do Speechmatics and Featherless accept direct browser-origin requests? (V3)
4. Can the Builder agent generate a working in-browser audio recorder, or is file upload the
   only reliable path? (V4)
5. Can the account **publish a publicly-reachable URL** (checked in an incognito window)? (V5)
6. When/how are the Speechmatics ($50) and Featherless ($25) promo codes delivered and
   redeemed? (V6)

Plus one decision that must be made **before** Aug 3, not during: Free tier (50 credits,
1 project) or the $20 Builder plan. See `PLAN.md` §5.3.
