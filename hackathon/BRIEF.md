# BRIEF — Voice-to-Ops for the AI Factory / Native.builder Hackathon

Read this first. It distills the event rules that matter, states the eligibility traps that can
disqualify an otherwise-good entry, maps the four judging criteria to specific product features,
lists every required submission artifact, and gives the key links. Everything here is sourced from
`REQUIREMENTS.md`, `PLAN.md`, `ASSUMPTIONS.md`, and `DEPLOYMENT-CONTEXT.md` in this repo — read those
for the full reasoning; this file is the executive distillation a judge or teammate can read standalone.

---

## 1. The event, in one paragraph

**AI Factory — Native.builder Hackathon** (lablab.ai × NativelyAI), online, **Aug 3–10, 2026**. The
entry must be a working app **built primarily inside native.builder** (`builder.nativelyai.com` /
`beta.nativelyai.com`), **during the Aug 3–10 window**, deployed to a **public URL**, demonstrated in a
**≤3-minute video**, with a defined problem, target user, and a list of external APIs/tools used.
Partner credits: **Speechmatics $50**, **Featherless $25**; promo-code delivery mechanism is ⚠ OPEN,
resolved by Day-1 verification V6 (see `hackathon/INTEGRATIONS.md` and `PLAN.md` §5.3).

---

## 2. The product (what we are pitching)

**Voice-to-Ops.** A field-service technician finishes an inspection — on a roof, in gloves — and
dictates the site note instead of filling in a form. The dictation is transcribed (Speechmatics),
converted into a validated typed report (an open model on Featherless: summary, findings with
severity/category/verbatim evidence, action items with a due window, materials, and an explicit
"things we couldn't determine" list), surfaced on a dashboard of jobs and open actions, and turned into
a one-click follow-up email draft.

- **Target user:** field service technicians and inspectors who currently lose useful information
  because structured forms lose to dictation on a jobsite. Demo persona: **HVAC inspector**
  (`ASSUMPTIONS.md` A-10 — illustrative, not exclusive; the schema and workflow generalize to any field
  service/inspection domain).
- **Value proposition:** turns a voice memo that would otherwise die on a phone into dispatch-ready,
  auditable data in under a minute, with every claim traceable to what was actually said.
- **The one meaningful end-to-end workflow to demo** (`ASSUMPTIONS.md` A-9): voice/text note in →
  structured report out → visible in a dashboard → follow-up email drafted. This is FR-1 through FR-7
  in `REQUIREMENTS.md`, and the entry must reproduce the **full** loop, not a subset — if native.builder
  constraints force a cut, the email draft step is cut **last-first** (lowest complexity, and a template
  render, not an LLM call).
- **In scope for the hackathon build:** the full FR-1..FR-7 loop, both providers wired live where
  Day-1 verification allows, the dashboard, the report screen with every schema field surfaced, the
  email draft (deterministic template).
- **Out of scope for the hackathon build:** authentication, multi-user, real email sending, i18n, the
  optional LLM email-polish pass (a build-week *experiment* only, per `AI-QUALITY.md` §2.5 — never a
  requirement), realtime/streaming transcription (batch only), and anything the prototype's non-goals
  (`REQUIREMENTS.md` §3) already exclude, unless the hackathon window specifically motivates revisiting
  one.

---

## 3. Eligibility traps — read this before writing a single native.builder prompt

| Trap | The rule | How this plan avoids it |
|---|---|---|
| **Built-in-window** | Nothing built before Aug 3, 2026 counts toward the entry (C-1). This repo's `prototype/` is **pre-window prep**, never the submission | `NATIVE-BUILDER-PLAYBOOK.md` describes *rebuilding* every capability inside native.builder from Aug 3 onward. No prototype code is copy-pasted; concepts, schemas, and prompts are ported, not the TypeScript itself (A-4, NG-6) |
| **Native.builder-primary** | The entry must be built **primarily with** native.builder, not merely deployed there after being written elsewhere | All application code for the entry originates from Builder-agent generation inside native.builder's chat/build flow. Manual code edits outside the platform, if any, must stay minor and are disclosed honestly in the write-up, never presented as the bulk of the build |
| **Public URL, not gated** | The submission needs a URL anyone (including a judge with no account) can open | Verified explicitly at **V5** (`PLAN.md` §5.3) by opening the published URL in an incognito window (A-8). Free-plan branding is cosmetic and does not fail this check; a login wall would |
| **No landing-page-only entry** | C-5 requires **≥1 meaningful end-to-end workflow**, not a static marketing page | The demo workflow is the full capture → transcribe → structure → dashboard → email loop (A-9), exercised live in the video, not described in prose over a hero section |
| **Working demo required** | The judged artifact must actually run the workflow, not claim to | Day-1 V1–V6 de-risk exactly the parts that could silently not work (secrets, CORS, audio capture, publish); the fallback ladder (`PLAN.md` §5.2) guarantees a working demo path exists even if live provider calls fail on demo day (pre-computed pipeline as the floor) |
| **This repo is not the entry** | Judges see the native.builder URL, video, and write-up — not this repository (A-3) | Nothing here needs public polish for judge consumption; `ASSUMPTIONS.md` A-12 attests the prep phase spent $0 and deployed nothing |

---

## 4. Judging criteria → what we show → where it lives

C-6 names four judging criteria. This table is the deliberate mapping — every criterion has a specific,
demonstrable feature behind it, not a generic claim.

| Judging criterion | What we show | Where it lives |
|---|---|---|
| **Application of Technology** | A real two-provider AI pipeline (Speechmatics STT batch job, submit→poll→fetch; an **open model** on Featherless doing schema-constrained structuring with a validated Zod contract, grounding checks, and a bounded retry) wired through a Supabase Edge Function proxy that solves both key-exposure and CORS in one move | Capture screen pipeline stepper (UX-SPEC §3 Screen 2, §5.2); `NATIVE-BUILDER-PLAYBOOK.md` steps 3–5 (Edge Functions, structuring prompt); `INTEGRATIONS.md` (endpoint-level detail); the eval harness run live on Aug 3 with real fixtures (Gate A checks) |
| **Presentation** | A deliberate "work order, not dashboard" visual identity (warm paper background, mono data typography, single safety-orange accent, severity as color+icon+word), a fully-specified processing/empty/error/warning state set, and a ≤3-min video that walks problem → workflow → native.builder usage | UX-SPEC §0 style direction, §5 states, §7 components — quoted verbatim into Builder-agent prompts (`NATIVE-BUILDER-PLAYBOOK.md` step 2); `DEMO-SCRIPT.md` (produced later, by launch-comms, out of scope for this pass) |
| **Business Value** | The dashboard's open-action count and per-job severity turn a voice memo into dispatchable, auditable work in under a minute; the follow-up email closes the loop to the customer with zero extra typing | Dashboard (UX-SPEC §3 Screen 1), Job Detail action items (Screen 3), Email Draft panel (Screen 4); `BRIEF.md` §2 value proposition read aloud in the demo video |
| **Originality** | An **open-model** structuring pipeline (not a proprietary frontier model) with an anti-hallucination schema designed specifically against this domain's failure modes: a required verbatim `evidence` span per finding, an explicit `unclear[]` array instead of padding, a three-value severity enum mapped to real dispatch behaviors, and no invented owner/date fields | `AI-QUALITY.md` §1 contract (ADR-0 in `PLAN.md`), the `hvac-003` hallucination-trap fixture (hypothetical/negation/cross-site traps) demoed live, the zero-findings graceful-degradation screen (`hvac-004`, UX-SPEC Screen 3b) |

---

## 5. Required submission artifacts (C-5)

Every item below gets its own checkbox with an acceptance check in `SUBMISSION-CHECKLIST.md`. Listed
here for the pitch-level view:

1. **Public deployed URL** — the native.builder-published app, reachable without login.
2. **≥1 meaningful end-to-end workflow** — the full Voice-to-Ops loop (§2 above), not a landing page.
3. **≤3-minute demo video** — problem, target user, live workflow walkthrough, native.builder usage
   callout. Script produced separately in `hackathon/DEMO-SCRIPT.md` (not part of this batch — see note
   below).
4. **Problem description** — §2 above, refined into submission-platform copy.
5. **Defined target user** — HVAC inspector persona (§2), generalizable framing per A-10.
6. **Explanation of native.builder usage** — which agents were used (Product Architect, Builder agent,
   Task Planner), what was prompted vs. manually adjusted, and the credit spend.
7. **List of external APIs/tools** — Speechmatics, Featherless, Supabase (Edge Functions), native.builder
   itself. Full detail in `INTEGRATIONS.md`.
8. **Eligibility statement** — this repo is prep only; the real entry is built in native.builder,
   in-window; no prep-phase work is presented as the entry (NG-9, A-3, A-4).

> **Note on `DEMO-SCRIPT.md`:** FR-15 assigns this file to the launch-comms pass, which runs after the
> native.builder entry exists (a shot list needs real screens to reference). It is intentionally **not**
> produced in this M6 batch. `SUBMISSION-CHECKLIST.md` still lists the demo video as a required artifact
> and flags the script's absence as ⚠ OPEN, resolved once launch-comms runs.

---

## 6. Key links

| Resource | Link | Status |
|---|---|---|
| native.builder app / sign-in | `beta.nativelyai.com` | VERIFIED (`DEPLOYMENT-CONTEXT.md` §2.2) |
| native.builder marketing/product | `builder.nativelyai.com` | VERIFIED |
| native.builder docs (Mintlify) | `docs-builder.nativelyai.com` | VERIFIED — several sub-pages (environment-variables, secrets, api, database, storage, integrations) 404 as of prep-phase probing; do not assume the *feature* is absent, just the doc page (`DEPLOYMENT-CONTEXT.md` §2.9) |
| native.builder Discord | `discord.gg/uP2TQVtkRj` | VERIFIED — the escalation channel for V1–V5 blockers (`DEPLOYMENT-CONTEXT.md` §2.3, `PLAN.md` §5.3 V5 branch b) |
| lablab.ai event page | lablab.ai (event slug not yet captured) | ⚠ OPEN — confirm exact event URL on Day 1; this is also where V6 (promo code delivery) gets answered |
| lablab.ai / hackathon Discord | ⚠ OPEN | Not yet captured in prep docs; find via the lablab.ai event page on Day 1 and record the invite link in this file's next revision |
| Speechmatics partner page (promo redemption) | ⚠ OPEN | `DEPLOYMENT-CONTEXT.md` §3 — assumed to be Speechmatics' own signup/billing portal, not inside native.builder; confirmed at V6 |
| Featherless partner page (promo redemption) | ⚠ OPEN | Same — assumed Featherless's own account/billing page; confirmed at V6 |
| Speechmatics docs | `docs.speechmatics.com` | VERIFIED — batch API + auth docs read during prep (`PLAN.md` P4, P5) |
| Featherless docs | `featherless.ai/docs` | VERIFIED — model catalogue + `/v1/chat/completions` params read during prep (`PLAN.md` P1–P3) |
| Supabase docs | `supabase.com/docs` | VERIFIED — Edge Functions + key model read during prep (`PLAN.md` P9) |

---

## 7. Eligibility statement (also required verbatim in `SUBMISSION-CHECKLIST.md`, SC-9)

> This repository (`prototype/` and `hackathon/`) is **pre-window preparation only**. No part of it is,
> or will be presented as, the hackathon submission. The actual competition entry for the AI Factory —
> Native.builder Hackathon is built **from scratch inside native.builder**, **during the Aug 3–10, 2026
> window**, and that entry — not this repository — is what gets submitted, demoed, and judged.
