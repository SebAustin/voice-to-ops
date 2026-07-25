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
| Speechmatics | API key (per promo code, TBA) | Read/inference scope for real-time or batch transcription (STT only — no account-admin scope needed) | Speech-to-text of dictated site notes | N/A — key does not exist yet; adapter built mock-only | Redeem promo code → generate key → run one real transcription call against a short fixture clip before building further; confirm response schema matches adapter's expectations |
| Featherless AI | API key (per promo code, TBA) | Inference-only scope, OpenAI-compatible chat/completions endpoint (no fine-tuning/admin scope needed) | Structuring transcript into typed report (summary/findings/actions/materials) | N/A — key does not exist yet; adapter built mock-only | Redeem promo code → generate key → run one real completion call with the exact prompt/schema used in mock mode; confirm JSON output validates against the same schema |
| native.builder (builder.nativelyai.com) | Account login / workspace access | Write/deploy scope (must be able to publish to a public URL, not just edit) | Building and deploying the actual hackathon entry | Confirm account exists and can log in; do NOT build the entry yet (ineligible before window opens) | On Aug 3, verify the account can both edit AND deploy/publish (not view-only) before committing build time to it |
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
  corresponding `*_API_KEY` values in `.env.local` (gitignored). No code changes required.

**A-2. Solo participant.**
- Why: Stated directly by the user; no team has been formed.
- Impact: Timeline (`hackathon/TIMELINE.md`) and scope must be sized for one person working part-time across
  Aug 3–10, not a multi-person team split.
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
- Impact: `TIMELINE.md` should include an early Day-1 checkpoint: log in, confirm publish/deploy capability,
  confirm the published URL is public.
- Override: If native.builder turns out to require a paid tier to deploy publicly, the user must decide
  whether to upgrade — flag this immediately rather than assuming free tier suffices.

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

**A-11. Repo tooling defaults to Node.js/TypeScript conventions (pnpm or npm, ESLint, Prettier, Vitest/Jest)
even though no package.json exists yet at time of writing this log.**
- Why: House web coding-style/testing/hooks rules assume a standard JS/TS toolchain; Next.js is explicitly
  named as the prototype stack.
- Impact: When the prototype is scaffolded, use repo-local tooling only (no ad-hoc remote script execution in
  hooks), per house rules.
- Override: If a different package manager is preferred, update this assumption and any hook configs
  accordingly before scaffolding.
