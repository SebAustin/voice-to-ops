# SUBMISSION-CHECKLIST.md

One checkbox per required submission artifact (`REQUIREMENTS.md` C-5 / FR-16), each with what it is,
where it gets produced, an acceptance check, and a trace to the brief's requirement wording
(`hackathon/BRIEF.md`). Fill this in against the **actual published native.builder entry** on Day 8
(`hackathon/TIMELINE.md`) — not against this repository, which is never the submission.

---

## Required artifacts

### ☐ 1. Public deployed URL

- **What it is:** the live `<project>.nativelyai.app` URL (or an organizer-approved alternate host, per
  `PLAN.md` §5.3 V5 branch c) where the entry runs, reachable by anyone without an account.
- **Where produced:** native.builder Publish action (`NATIVE-BUILDER-PLAYBOOK.md` §9 step 1).
- **Acceptance check:** open the URL in an incognito/private browser window, on a device that has never
  logged into the builder account. It loads with no login wall and the workflow runs. Verified twice —
  once at Day-1 V5, once again at the final Day-6 publish check (`TIMELINE.md` Day 6).
- **Brief wording traced:** `BRIEF.md` §5.1, C-5 "public deployed URL."

### ☐ 2. ≥1 meaningful end-to-end workflow (not a landing page)

- **What it is:** the full Voice-to-Ops loop — voice/text note in → structured report out → visible on a
  dashboard → follow-up email drafted (`ASSUMPTIONS.md` A-9; FR-1 through FR-7).
- **Where produced:** the native.builder-built app itself — Dashboard, Capture, Job Detail, Email Draft
  screens (`NATIVE-BUILDER-PLAYBOOK.md` §5).
- **Acceptance check:** from the published URL, complete the loop live: select/upload a fixture or clip →
  watch the pipeline reach Ready → see the structured report with every field on screen (findings with
  category + evidence, action items with dueWindow, materials, unclear list) → open the email draft →
  copy it. Confirm this is demonstrable **without narration explaining what would happen** — it actually
  happens.
- **Brief wording traced:** `BRIEF.md` §3 "no landing-page-only entry"; `REQUIREMENTS.md` C-5.

### ☐ 3. ≤3-minute demo video

- **What it is:** a video walking problem → target user → live end-to-end workflow → native.builder usage
  callout, per FR-15.
- **Where produced:** recorded on Day 8 (`TIMELINE.md`) from a script in `hackathon/DEMO-SCRIPT.md`.
- **⚠ OPEN — this checklist item cannot be fully ticked by this M6 batch.** `DEMO-SCRIPT.md` is
  deliberately **not produced here**: it is owned by a later launch-comms pass that needs the finished
  native.builder screens to script shots against (a shot list written before the entry exists would be
  guessing). Resolved when that pass runs, before Day 8.
- **Acceptance check (once produced):** video runs ≤3:00, shows the live app (not slides describing it),
  and explicitly names native.builder as the build platform.
- **Brief wording traced:** `BRIEF.md` §5 item 3; `REQUIREMENTS.md` C-5, FR-15.

### ☐ 4. Problem description

- **What it is:** the field-service voice-note-dies-on-a-phone problem statement (`BRIEF.md` §2).
- **Where produced:** written into the lablab.ai submission form directly, adapted from `BRIEF.md` §2.
- **Acceptance check:** a reader with zero context on this project understands, in under 30 seconds, what
  breaks today and what this product fixes.
- **Brief wording traced:** `BRIEF.md` §5 item 4; `REQUIREMENTS.md` C-5.

### ☐ 5. Defined target user

- **What it is:** the HVAC inspector persona (`BRIEF.md` §2; `ASSUMPTIONS.md` A-10 — illustrative, the
  workflow generalizes to other field-service/inspection domains).
- **Where produced:** submission form, adapted from `BRIEF.md` §2.
- **Acceptance check:** the target user is a specific, concrete role (not "businesses" or "everyone"),
  and the demo video's persona framing matches this description exactly.
- **Brief wording traced:** `BRIEF.md` §5 item 5; `REQUIREMENTS.md` C-5.

### ☐ 6. Explanation of native.builder usage

- **What it is:** which native.builder agents were used (Product Architect, Builder agent, Task
  Planner), what was prompted versus manually adjusted, and roughly how much credit was spent.
- **Where produced:** submission form + demo video callout, drawn from the actual Day 1–8 build log
  (`TIMELINE.md`) and the credit tracking against the 8/35/7 budget (`ASSUMPTIONS.md` A-14).
- **Acceptance check:** the explanation is specific and honest — it names real prompts and real credit
  numbers, not a generic "we used AI to help build this."
- **Brief wording traced:** `BRIEF.md` §5 item 6; `REQUIREMENTS.md` C-5.

### ☐ 7. List of external APIs/tools

- **What it is:** Speechmatics, Featherless, Supabase (Edge Functions), native.builder itself — with what
  each was used for.
- **Where produced:** `hackathon/INTEGRATIONS.md` §5 summary table, copied/adapted into the submission
  form.
- **Acceptance check:** every provider actually called by the published app (live or as the documented
  fallback) is listed; no provider is listed that isn't actually integrated.
- **Brief wording traced:** `BRIEF.md` §5 item 7; `REQUIREMENTS.md` C-5, FR-13.

### ☐ 8. Eligibility statement

- **What it is:** an explicit statement that this repository is prep only, is never presented as the
  submission, and that the real entry was built in native.builder during Aug 3–10, 2026 (`REQUIREMENTS.md`
  SC-9, NG-9).
- **Where produced:** this file (§ below) and `hackathon/BRIEF.md` §7, both stating it verbatim; also
  restated in the submission form's free-text fields if the platform allows it.
- **Acceptance check:** the statement appears, word-for-word or in substance, in at least these two prep
  docs, and nothing in the submission implies the prototype in this repo *is* the entry.
- **Brief wording traced:** `REQUIREMENTS.md` C-5's implicit eligibility requirement, made explicit by
  SC-9 and NG-9.

---

## Eligibility attestations (required verbatim, per SC-9)

**Built in-window.** The submitted entry was built entirely between **Aug 3, 2026** and the submission
deadline on **Aug 10, 2026**. No part of the judged application existed, in any form, before Aug 3, 2026.

**Primarily native.builder.** The submitted entry's application code originates from native.builder's
Product Architect and Builder-agent generation, prompted per `hackathon/NATIVE-BUILDER-PLAYBOOK.md`. Any
manual adjustment outside the platform (if any occurred) was minor and is disclosed honestly in the
"native.builder usage" submission field (checklist item 6) — never presented as the bulk of the build.

**Prototype-not-ported statement.** The `prototype/` Next.js application in this repository is a
**disposable, pre-window blueprint only** (`ASSUMPTIONS.md` A-4, `REQUIREMENTS.md` NG-6). Its TypeScript
source code was never copied, ported, or transplanted into the native.builder entry. What carried across
was *decisions* — the report schema, the structuring prompt, the guardrail rules, the wireframe layouts,
the design tokens, and the secrets/proxy topology — each re-typed or pasted as prompt text into
native.builder's own agents during the Aug 3–10 window, per `hackathon/NATIVE-BUILDER-PLAYBOOK.md`. No
compiled or hand-written prep-phase code executes inside the judged entry.

> This repository (`prototype/` and `hackathon/`) is pre-window preparation only. No part of it is, or
> will be presented as, the hackathon submission. The actual competition entry for the AI Factory —
> Native.builder Hackathon is built from scratch inside native.builder, during the Aug 3–10, 2026 window,
> and that entry — not this repository — is what gets submitted, demoed, and judged.

---

## Zero-spend / zero-deploy attestation carried forward (SC-11, second half)

`ASSUMPTIONS.md` A-12 records that the **prep phase** (through Aug 2, 2026) spent $0 and deployed
nothing. This checklist's job is to confirm that attestation **still reads true against the finished
repo** once build week starts spending real money and deploying a real app — because that spend and
deploy activity all happens inside native.builder / the partner platforms during Aug 3–10, never inside
this repository. Re-check before final submission: this repo still contains no Dockerfile, no
`vercel.json`/`netlify.toml`, no hosting credentials, and no committed API key, and no deployment config
(`.github/workflows/ci.yml` exists but is a test-only gate — it deploys nothing and holds no
credentials) — all real spend and deployment activity lives in native.builder, Supabase, Speechmatics,
and Featherless, not here.

---

## ☐ Pre-submission secret scan (security finding M-5)

Run the scanner from the **repo root**, not from inside `prototype/`, so it covers `PLAN.md`,
`ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md`, and everything under `hackathon/` — exactly where Day-1
verification answers and any pasted promo code or key fragment land (`hackathon/INTEGRATIONS.md` §0).

- **What it is:** `node prototype/scripts/scan-secrets.mjs` invoked with the working directory set to the
  repo root, immediately before the final commit/submission (also see `hackathon/NATIVE-BUILDER-PLAYBOOK.md`
  §3.4).
- **Where produced:** run manually from the repo root; the scanner itself is owned by the prototype's
  builder and is not edited by this checklist.
- **Expected output:** `OK — 0 failing findings across 133 files (0 warning(s))`. Verified as of this
  writing: run from the repo root, the scanner now correctly walks all 133 tracked files, including
  `PLAN.md` and everything under `hackathon/`, and returns clean with **zero** warnings — the
  lockfile-exclusion and `sha512-` false-positive behavior noted in an earlier draft of this checklist no
  longer applies; it was fixed upstream in the scanner.
- **Acceptance check:** the run must print exactly `0 failing findings` **and** `0 warning(s))`. **Any
  finding or warning is treated as real and investigated before submitting — never dismissed as noise.**
  If a future scanner change reintroduces false positives, that is itself a regression to report, not a
  pattern to route around by eyeballing the output.
- **Before the final pre-submission run:** once V6 (Day 1) reveals the promo codes' actual shape, add the
  promo-code pattern to the scanner (`PLAN.md` §10 already schedules this) so the last run before
  submission also covers that pattern, not just the seven patterns that existed at prep time.
- **Brief wording traced:** `REQUIREMENTS.md` SC-11 / `ASSUMPTIONS.md` A-12 (no committed secrets), made
  concrete by `SECURITY.md` finding M-5.
