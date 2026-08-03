# Assumptions Log

Each entry: **What was assumed** — why — how to override.

---

## Credential-Scope Preflight

For every external service touched during prep or planned for the hackathon build, record here which
credential is needed, its required scope, and how that scope gets verified. No live credentials are used
during prep (see A-1 below); this table exists so build week starts with known-good scopes instead of
discovering permission gaps at deploy time.

| Service | Credential needed | Required scope | Used for | Verify now (pre-window) | Verify Day 1 (in-window) |
|---|---|---|---|---|---|
| Speechmatics | API key (per promo code, TBA); optionally short-lived JWTs minted from it | Read/inference scope for batch transcription (STT only — no account-admin scope needed). JWT mint capability is part of the same key's scope | Speech-to-text of dictated site notes | N/A — key does not exist yet; adapter built mock-only | Redeem promo code → generate key → run one real transcription call against a short fixture clip before building further; confirm response schema matches adapter's expectations; **also confirm whether batch `/v2/jobs` accepts a temporary JWT and whether a job cancel/delete endpoint exists** (PLAN.md V2) |
| Featherless AI | API key (per promo code, TBA) | Inference-only scope, OpenAI-compatible chat/completions endpoint (no fine-tuning/admin scope needed) | Structuring transcript into typed report (summary/findings/actions/materials/unclear) | N/A — key does not exist yet; adapter built mock-only | Redeem promo code → generate key → run one real completion call with the exact prompt/schema used in mock mode; confirm JSON output validates against the same schema. **No browser-auth mechanism exists for this provider — it must be proxied** |
| Supabase (proxy layer for build week) | Project URL + `sb_publishable_…` (browser) and `sb_secret_…` (Edge Function only) | Edge Function deploy scope; secret-set scope. The publishable key is the only one that may reach a browser | Server-side proxy holding the Speechmatics and Featherless keys (PLAN.md §5.1) | Confirm a Supabase account exists and can create a project; do NOT create the entry's project yet | Create project → `supabase secrets set` both provider keys → deploy two functions → confirm the browser bundle contains no `sb_secret_` or provider key |
| native.builder (builder.nativelyai.com) | Account login / workspace access | Write/deploy scope (must be able to publish to a public URL, not just edit) | Building and deploying the actual hackathon entry | Confirm account exists and can log in; **decide Free vs $20 Builder plan before Aug 3** (see A-14); do NOT build the entry yet (ineligible before window opens) | On Aug 3, verify the account can both edit AND deploy/publish (not view-only) before committing build time to it |
| Hosting/deploy target used by native.builder | Whatever native.builder issues (likely automatic on publish) | Deploy/publish scope, public (unauthenticated) read access to the resulting URL | Satisfying "publicly accessible URL" submission requirement | Not applicable — no deploy in prep phase | Immediately after first publish, open the URL in a private/incognito window to confirm it is public, not gated behind login |
| lablab.ai / hackathon submission platform | Participant account | Standard participant scope (submit + edit own submission) | Submitting the final entry, video, and write-up | Confirm account/registration exists for the event | Re-confirm before final submission that the account can still edit/attach files up to the deadline |

General rule applied above: **a capability required at deploy time (e.g., a write-scoped native.builder
account, a public-read hosting URL) is validated as a Day-1 assumption during the window, not discovered on
submission day.**

---

## Assumption Entries

**A-1. No Speechmatics or Featherless API keys exist yet; promo codes are marked "TBA" by organizers.**
- Why: Hackathon rules state promo codes will be provided closer to/at the event; none are available at
  time of writing (2026-07-25, event starts 2026-08-03).
- Impact: Prototype must be mock-first by default; live mode exists in code but is inert without env-supplied
  keys.
- Override: Once codes/keys are available, set `SPEECHMATICS_MODE=live`, `FEATHERLESS_MODE=live`, and the
  corresponding `*_API_KEY` values in `.env.local` (gitignored). No code changes required. (Mode precedence:
  per-provider var → `MOCK_MODE` → mock. See `PLAN.md` §4.6.)

**A-2. Solo participant.**
- Why: Stated directly by the user; no team has been formed.
- Impact: Timeline (`hackathon/TIMELINE.md`) and scope must be sized for one person working part-time across
  Aug 3–10, not a multi-person team split. It also means "escalate" has exactly one addressee — the user —
  so every escalation path in `PLAN.md` names a concrete decision the user makes, not a person to page.
- Override: If teammates join before the window, re-scope `TIMELINE.md` to parallelize build/video/docs work.

**A-3. Judges access the native.builder-deployed URL, not this repository.**
- Why: Submission requirements only mention a public URL, demo video, and written artifacts — not a source
  code repo.
- Impact: This repo (prototype + prep package) never needs to be made public or linked in the submission; no
  effort spent polishing this repo for external/judge consumption.
- Override: If the hackathon later requires a public repo link, revisit NG-4 (no production polish) and add a
  README pass before the deadline.

**A-4. Prototype code is never ported as the submission; it is reference/blueprint only.**
- Why: Eligibility rule requires the entry be built primarily with native.builder during the window. Reusing
  this repo's TypeScript code as the actual product would violate that rule.
- Impact: `NATIVE-BUILDER-PLAYBOOK.md` maps *concepts and validated prompts/schemas* to native.builder steps,
  not literal code transplantation. Prototype is disposable after the window opens.
- Override: None — this is a hard eligibility constraint, not a preference.

**A-5. No money spent and nothing deployed during the prep phase (now through Aug 2, 2026).**
- Why: User decision; also protects against redeeming promo codes before their effective/expiry window is
  known, and avoids standing infra that isn't needed yet.
- Impact: All provider calls in the prototype are mock mode by default; no hosting/deploy config is added to
  the prototype; no paid tier of any tool is used.
- Override: If a specific pre-window paid step becomes necessary (e.g., confirming key activation), the user
  must explicitly approve the spend first.

**A-6. Speechmatics scope needed is transcription/inference only — no account-admin or billing scope.**
- Why: The product only needs to submit audio and receive a transcript; no account management functionality
  is part of the product.
- Impact: When the promo-code key is issued, request/verify the narrowest scope that supports the
  transcription endpoint used.
- Override: If native.builder's integration mechanism requires a broader scope (e.g., a workspace-level key
  rather than a scoped API key), document that exception in this file when discovered.

**A-7. Featherless AI scope needed is inference (chat/completions) only, OpenAI-compatible endpoint.**
- Why: Product only needs to send a transcript + prompt and receive a structured completion; no model
  fine-tuning, deployment, or account management is required.
- Impact: Adapter is built against the standard OpenAI-compatible chat completions shape; a `mock` provider
  returns fixture JSON that already conforms to the target schema.
- Override: If Featherless requires a different endpoint/scope for the specific open model chosen, update
  `hackathon/INTEGRATIONS.md` and this table together.

**A-8. native.builder requires a write/deploy-scoped account, verified before build time is committed to it.**
- Why: Submission requires a live public URL; an edit-only or trial-limited account that cannot publish would
  be discovered too late if not checked on Day 1.
- Impact: `TIMELINE.md` includes an early Day-1 checkpoint (PLAN.md V5): log in, confirm publish/deploy
  capability, confirm the published URL is public in an incognito window.
- Override: If native.builder turns out to require a paid tier to deploy publicly, the user decides whether
  to upgrade — this is pre-authorized as a $20 decision under A-14 so it does not stall on Day 1.

**A-9. "Meaningful end-to-end workflow" is interpreted as: voice/text note in → structured report out →
visible in a dashboard → follow-up email drafted**, matching FR-1 through FR-7 in `REQUIREMENTS.md`.
- Why: Hackathon rules require more than a landing page but don't define "meaningful" precisely; this
  interpretation covers input, AI processing, and a usable output surface.
- Impact: The native.builder playbook is scoped to reproduce this full loop, not a subset.
- Override: If native.builder's constraints make the full loop infeasible in-window, cut scope by dropping the
  email draft step last (it's the lowest-complexity, highest-cut-first feature) and note the change in
  `hackathon/BRIEF.md`.

**A-10. Demo persona (HVAC inspector) and fixture domain (HVAC field inspection) are illustrative, not
exclusive.**
- Why: Chosen as a concrete, judge-legible example; the underlying workflow (voice note → structured
  ops report) generalizes to other field service domains.
- Impact: Fixtures and copy use HVAC examples; this doesn't preclude reframing the pitch for a broader "field
  service / inspection" market in `BRIEF.md`.
- Override: If a different persona resonates better after research, swap fixtures/copy — the schema and
  workflow are domain-agnostic by design.

**A-11. Repo tooling defaults to Node.js/TypeScript conventions (npm, ESLint, Prettier, Vitest, Playwright).**
- Why: House web coding-style/testing/hooks rules assume a standard JS/TS toolchain; Next.js is explicitly
  named as the prototype stack.
- Impact: Use repo-local tooling only (no ad-hoc remote script execution in hooks), per house rules. Exact
  versions are pinned at scaffold time and recorded by the M0 preflight probe (`PLAN.md` §8 M0).
- Override: If a different package manager is preferred, update this assumption and any hook configs
  accordingly before scaffolding.

**A-12. Zero-spend / zero-deploy attestation for the prep phase (satisfies REQUIREMENTS SC-11).**
- **Attestation:** Throughout the prep phase (2026-07-25 → 2026-08-02) the prototype was developed and
  demonstrated **entirely in mock mode**. No Speechmatics or Featherless API key was created, redeemed, or
  used; no promo code was redeemed; no paid tier of any tool was purchased; no application was deployed to
  any public host; and no deployment configuration or hosting credential exists anywhere in this repository.
  The only network access used during prep was reading public documentation.
- Why recorded here: SC-11 requires this to be documented rather than merely true, so it can be checked by
  reading one file.
- How verified: `.env.example` ships with empty key fields; `npm run scan:secrets` returns clean; the repo
  contains no Dockerfile, no `vercel.json`/`netlify.toml`, no hosting credentials, and no deployment
  config (`.github/workflows/ci.yml` exists but is a test-only gate — it deploys nothing and holds no
  credentials); the eval results directory contains no live-provider run.
- Override / maintenance: this paragraph must be re-checked (and amended with dates) the first time any live
  call is made — which is scheduled for Aug 3, inside the window, not before.
- **Amendment (2026-08-03, in-window):** the prep-phase attestation above stands unchanged for its stated
  period (2026-07-25 → 2026-08-02). On Aug 3 — inside the window — the repo was pushed to
  `github.com/SebAustin/voice-to-ops` (public) and the prototype was deployed **in mock mode** to
  `voice-to-ops-prototype.vercel.app` as a rehearsal/supplementary demo (no keys, no live provider calls,
  free tier, $0). This Vercel URL is NOT the submission's Demo Application URL — that must be the
  native.builder entry built during the window.

**A-13. The four fixture transcripts are recorded as audio *during* the window, not before it.**
- Why: Recording requires the user personally (it is their voice, their phone) and cannot be scheduled by
  tooling in the prep phase; transcribing the recordings requires a Speechmatics key that does not yet exist
  (A-1), and doing it pre-window would violate A-5. Recording without transcribing would produce untested
  artifacts and a false sense of coverage.
- Impact: `REQUIREMENTS.md` R-4 (audio realism) stays open through the prep phase by design. The prototype's
  guaranteed demo input is the **text fixture** path; audio is exercised on Day 1 of the window.
  `prototype/fixtures/audio/README.md` is written during prep and specifies exactly what to record (4 clips,
  ≤60 s each, `.m4a`, phone mic, one recorded deliberately in a noisy environment) so the recording session
  is a 20-minute task on Aug 3 rather than a design exercise.
- Override: If the user wants to record earlier, that is free and harmless — but do **not** transcribe until
  a key exists, and update A-5/A-12 if any live call is made.

**A-14. The native.builder plan tier is decided before Aug 3, not during it.**
- Why: The Free plan is 50 one-time credits and **1 project** (DEPLOYMENT-CONTEXT §2.8). That means there is
  no free scratch project for Day-1 capability testing, and every verification prompt consumes the same
  credit pool as the build. Discovering this at 09:00 on Aug 3 costs the most valuable hours of the window.
- **Second, independent reason to prefer the paid tier: the Free plan has no version revert.** Per
  DEPLOYMENT-CONTEXT §2.2, snapshot/revert is a paid-plan feature. In a one-week solo build where the
  Builder agent regenerates whole components from a single prompt, "undo a bad generation" is not a
  convenience — it is the difference between losing ten minutes and losing an evening. A regression on Aug 8
  with no revert is a worse outcome than $20.
- Impact: The user makes one call before the window opens: (a) stay Free — then V1–V4 run inside the real
  entry project against an explicit credit budget (**8 credits verification / 35 build / 7 slack**), with no
  revert safety net — or (b) buy the $20 Builder plan: 100 credits/month, multiple projects, version revert,
  and no Natively branding on the published app. This is also the pre-authorization that unblocks A-8 if
  publishing turns out to require a paid tier.
- **Overrun trigger (make this mechanical, not a judgement call):** track credits spent during V1–V4. **The
  moment verification passes 8 credits, stop and take one of two actions — execute the A-14 upgrade, or stop
  verifying entirely and fall to `PLAN.md` §5.2 rung 3 (pre-computed pipeline).** Do not keep verifying "just
  one more prompt" out of the build budget; that is how a week-long build arrives at Aug 8 with 6 credits
  left and an unfinished dashboard. The same trigger applies to the build budget: past 35 build credits,
  scope is cut per `PLAN.md` §8's cut order rather than credits borrowed from slack.
- Impact on budget: option (b) is a $20 spend **inside** the window, which C-4 permits only with explicit
  user approval — hence deciding it in advance rather than mid-build.
- Override: If the user declines any spend, option (a) is fully workable; the credit budget above then
  becomes a hard constraint and `TIMELINE.md` must treat regenerations as expensive.
