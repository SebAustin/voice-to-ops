# Deployment Context — Voice-to-Ops

Captures the deployment/runtime context for the two environments this project will pass
through: a throwaway local prototype now, and the real native.builder build during the
hackathon window (Aug 3–10, 2026).

Legend: **VERIFIED** = confirmed by fetching official docs/source content in this session.
**ASSUMED** = reasonable inference, not confirmed. **OPEN QUESTION** = must verify during
build week, do not assume.

---

## 1. Environment A — Local Prototype (now, pre-hackathon)

Purpose: throwaway Next.js app to validate the product flow (voice note → transcript →
structured report → action items → email draft) before the team touches native.builder at
all. Not deployed anywhere; runs on a developer machine only.

### 1.1 Runtime

- Node.js + Next.js dev server (`next dev`), local only.
- **No hosting/deploy target for this phase.** No Vercel, no Docker, no public URL. This is
  explicitly out of scope until the native.builder build week — do not provision or deploy it.
- Working directory has a space in its path (`AI Factory`) — any local scripts/tooling must
  quote paths.

### 1.2 Env-var contract (`.env.example` shape)

No real keys exist yet (partner promo codes are TBA — see §3). The prototype must run fully
in mock mode with this env file present but unpopulated:

```bash
# --- Provider mode ---
# When true, both Speechmatics and Featherless calls are served by local mocks/fixtures.
# Default true until real keys/credits are issued.
MOCK_MODE=true

# --- Speechmatics (speech-to-text) ---
# Batch transcription API key. Leave blank while MOCK_MODE=true.
SPEECHMATICS_API_KEY=
# Optional: override default API base if a region-specific endpoint is required.
SPEECHMATICS_API_URL=https://asr.api.speechmatics.com/v2

# --- Featherless (OpenAI-compatible open-model inference) ---
FEATHERLESS_API_KEY=
FEATHERLESS_API_URL=https://api.featherless.ai/v1
FEATHERLESS_MODEL=meta-llama/Meta-Llama-3.1-8B-Instruct  # placeholder, confirm at build time

# --- App ---
NEXT_PUBLIC_APP_NAME=Voice-to-Ops
# Node env, standard Next.js convention
NODE_ENV=development
```

Rules:
- `.env.example` is committed with empty/placeholder values only; `.env.local` (gitignored)
  holds any real values later and is never committed.
- All provider calls go through a thin adapter (`lib/speechToText.ts`, `lib/llm.ts` or
  equivalent) so swapping mock ↔ real implementation is a single conditional on `MOCK_MODE`,
  not scattered `if` checks.

### 1.3 Mock-mode substitution

- **Speechmatics mock**: a small set of canned audio-note transcripts (fixture JSON/text)
  keyed by a mock "uploaded file" id or by picking from a short list in a dev-only UI. No
  actual audio decoding required for the prototype; a fake upload control is enough to
  exercise the UI flow.
- **Featherless mock**: a deterministic function that takes a transcript string and returns a
  fixed-shape structured report (typed report object + action items array) without calling any
  LLM — either hardcoded per fixture or a trivial rule-based extraction, so the dashboard and
  email-draft views have real-shaped data to render against.
- Both adapters should log clearly (`[MOCK] Speechmatics call skipped`, etc.) so it is obvious
  during the local demo that no real API traffic is happening.
- This lets the whole pipeline (upload → transcript → structured report → dashboard → email
  draft) be built and demoed locally with zero external dependencies and zero cost.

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
- **OPEN QUESTION**: How (or whether) a native.builder-generated app can store an arbitrary
  third-party API key (e.g. `SPEECHMATICS_API_KEY`, `FEATHERLESS_API_KEY`) server-side and call
  it without exposing the key in client-side bundle code. The formal docs have no page for
  `environment-variables`, `secrets`, or `api` (all 404'd). Since output apps are Vite+React
  (client-rendered) and the FAQ says backend-only services are out of scope, there is a real
  risk that any non-BYOK third-party API call has to be made **from the browser**, which would
  expose the key client-side and likely hit **CORS** for both Speechmatics and Featherless.
  **Must verify during build week** — ask in the native.builder Discord
  (`discord.gg/uP2TQVtkRj`) or test directly: create a scratch project, ask the Builder agent
  to "call an external REST API with a server-stored secret" and observe what it produces
  (does it proxy through Supabase Edge Functions? a serverless function layer we haven't seen
  documented? or does it just inline `fetch` with the key in client code?).
- **OPEN QUESTION**: Whether Supabase integration (the one confirmed database integration)
  exposes Edge Functions / server-side compute that could act as a proxy for Speechmatics and
  Featherless calls, keeping keys off the client. Not covered in the docs pages fetched.

### 2.4 Audio upload/recording — UNVERIFIED / OPEN QUESTION

- No docs page or tutorial content found describing native audio recording or file-upload
  capability, in-browser `MediaRecorder` support, or any audio-specific component library.
  Not confirmed present or absent.
- **OPEN QUESTION**: Whether the Builder agent can reliably generate a working in-browser audio
  recorder (`getUserMedia`/`MediaRecorder`) inside the generated Vite+React app, and whether a
  plain `<input type="file" accept="audio/*">` upload path works cleanly as a fallback. Test
  early in build week — this is a critical-path capability for the product.

### 2.5 External API calls (Speechmatics, Featherless) — OPEN QUESTION

- Speechmatics batch transcription and Featherless chat completions are both standard REST
  APIs designed to be called server-side (Speechmatics for file upload + polling; Featherless
  is OpenAI-compatible, typically called with a bearer token that should not sit in client JS).
- Given §2.3's findings, the safe working assumption until proven otherwise is: **treat
  native.builder apps as client-only** for planning purposes, and confirm during build week
  whether a proxy/back-end mechanism exists (Supabase Edge Functions, or an undocumented
  serverless layer) before deciding whether Speechmatics/Featherless calls can be made safely.
  If no such mechanism exists, the fallback plan is calling the APIs directly from the browser
  with the risk of (a) exposing the API key in the shipped bundle and (b) CORS rejection from
  Speechmatics/Featherless if their APIs don't allow browser-origin requests — both must be
  checked against each provider's own docs/support during build week, not assumed.

### 2.6 Data storage / auth — PARTIALLY VERIFIED

- **VERIFIED**: Supabase is a documented Integration (per tutorial) usable for persistence,
  e.g. "Add Supabase persistence so tasks survive page reloads" — Builder agent generates
  schema + client setup; requires a Supabase project URL + anon key supplied by the user.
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

- Free plan: 50 one-time credits, 1 project, 2 workspace members, standard models only, rate
  limits 80 msgs/hr and 400/day. No monthly renewal.
- Paid tiers (Builder $20/mo/100cr, Pro $50/mo/400cr, Business $200/mo/2000cr, Scale
  $700/mo/10000cr) add more projects/members/premium models/custom domains/staged deploys.
- Tutorial notes a full small app (PRD + build) used under 10 credits on a standard model —
  useful signal that iterative prompting during the hackathon should be affordable within Free
  tier, but premium models and heavy iteration could burn through 50 credits fast; plan
  prompts deliberately (see native.builder's own "Prompting best practices" doc: build
  incrementally, one fix per prompt, use Product Architect before Builder to avoid rework).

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
  for the final integration checkpoints).

---

## 4. Risk list

| # | Risk | Likely impact | Mitigation / fallback |
|---|------|----------------|------------------------|
| 1 | native.builder apps are client-only (Vite+React, "backend-only services out of scope" per FAQ); no confirmed way to keep `SPEECHMATICS_API_KEY`/`FEATHERLESS_API_KEY` server-side | API keys exposed in shipped JS bundle | Verify Supabase Edge Functions (or any proxy layer) day 1 of build week; if none exists, scope keys as narrowly as partner terms allow, rotate after the event, and treat the public URL as inherently sharing the key — flag this to the team explicitly before publishing |
| 2 | Speechmatics/Featherless APIs may reject direct browser-origin calls (CORS) | Transcription/inference calls fail silently or with opaque network errors | Test a bare `fetch()` call to each API from a deployed native.builder preview URL early; if blocked, look for an official CORS-friendly endpoint or a documented proxy option from each provider |
| 3 | No confirmed in-browser audio recording capability in native.builder-generated apps | Can't capture voice notes directly from mic | Fall back to file upload (`<input type="file" accept="audio/*">`) for recorded audio (e.g. voice memos exported from phone), which sidesteps `MediaRecorder` reliability entirely |
| 4 | Partner credit exhaustion ($25 Featherless / $50 Speechmatics) during iterative build-week testing | Runs out of real-API testing budget before demo/judging | Default to mock mode for all UI/UX iteration; reserve real API calls for scripted, minimal integration-verification passes and the final demo rehearsal |
| 5 | native.builder Free-tier credit/rate limits (50 one-time credits, 80 msgs/hr, 400/day) could throttle a team mid-build | Lost building time during the 1-week window | Confirm plan tier before the event starts; if staying Free, front-load Product-Architect scoping (cheap) and batch Builder-agent prompts to avoid rework-driven regenerations |
| 6 | Promo codes TBA — unknown redemption flow/timing | Team may be blocked waiting on codes right at event start | Have the mock-mode prototype fully functional so early build-week hours aren't blocked on external credit activation |
| 7 | No documented native.builder auth/session feature | Dashboard/report data may be effectively public once published | If access control matters for the demo, evaluate Supabase Auth (via the confirmed Supabase integration) rather than assuming a built-in mechanism |

---

## 5. Summary of what to verify first during build week (Aug 3)

1. Can a native.builder app make a server-side (not client-exposed) call to an external REST
   API? (Supabase Edge Functions or otherwise.)
2. Does Speechmatics' batch transcription API accept direct browser-origin requests, or does
   it require a server-side call?
3. Does Featherless' OpenAI-compatible endpoint accept direct browser-origin requests?
4. Can the Builder agent generate a working in-browser audio recorder, or is file upload the
   only reliable path?
5. When/how are the Speechmatics ($50) and Featherless ($25) promo codes delivered and
   redeemed?
