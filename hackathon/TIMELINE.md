# TIMELINE.md — Aug 3–10, 2026 (solo, part-time-compatible)

Sized for one person (`ASSUMPTIONS.md` A-2, `REQUIREMENTS.md` C-3). Every day ends with an explicit
go/no-go check. The cut order (from `PLAN.md` §8, adapted for the native.builder build) is fixed in
advance so a bad day doesn't turn into a scope debate under pressure — see §9 below. Solo time risk is a
named risk (`PLAN.md` RK-4 / `REQUIREMENTS.md` R-5): **build in slack, don't discover the need for it on
Aug 9.**

Total demo-loop capability (FR-1..FR-7) does not change across the week — what changes is how much of it
runs on live providers versus fixtures. The **guaranteed floor never moves**: the full workflow always
runs, at minimum on pre-computed fixture data (`PLAN.md` §5.2 rung 3).

---

## Day 1 — Aug 3 (Monday): Preflight, credit activation, audio fixtures, app skeleton

**Morning (timeboxed 90 min): Day-1 verification.** Run V1 → V2/V3 → V4 → V5 → V6 in that order, per
`NATIVE-BUILDER-PLAYBOOK.md` §3. Track credit spend against the 8-credit verification budget
(`ASSUMPTIONS.md` A-14) — if it crosses 8, stop immediately and either execute the pre-authorized $20
upgrade or drop straight to the pre-computed-pipeline fallback for the rest of the week.

**Late morning: promo code redemption (V6-dependent).** If codes are locatable, redeem both
(Speechmatics $50, Featherless $25) on their respective provider portals — not inside native.builder.
Generate keys, store as Supabase Edge Function secrets (never in the app bundle). If codes are not yet
available, proceed in mock/fixture mode; this does not block anything else today.

**Early afternoon: Product Architect scoping pass + app skeleton.** Run the Product Architect prompt
(`NATIVE-BUILDER-PLAYBOOK.md` §4), confirm the PRD reflects the four-screen scope, then run the design
tokens prompt (§5.1) and at least the Dashboard + Capture screen prompts (§5.2) so a skeleton app exists
by end of day.

**Late afternoon: audio fixture recording session (`ASSUMPTIONS.md` A-13, ~20 minutes of actual
recording).** Record the four HVAC dictation clips specified in `prototype/fixtures/audio/README.md`
(≤60s each, `.m4a`, phone mic, one deliberately in a noisy environment). This is scheduled today, not
earlier, because it needs the user's own voice and — for transcription — a key that didn't exist before
today. Recording does not require a key; transcribing them does, and that happens once a Speechmatics key
is live (Day 2 or later, whenever V2/V6 clear).

**Go/no-go (end of Day 1):**
- ✅ **Go** if: V1–V6 all answered (even if some are "no" — every "no" has a fallback), plan-tier decision
  is executed (not still pending), and a skeleton app exists with the Dashboard and Capture screens
  visible in the native.builder preview.
- ❌ **No-go** if: V5 is unresolved (can't confirm publish capability) — this blocks the whole submission
  and must be escalated per `PLAN.md` §5.3's V5 branches before Day 2 starts, not carried forward hoping
  it resolves itself.

---

## Day 2 — Aug 4 (Tuesday): Full screen build, mock/fixture pipeline end-to-end

Mirrors the "thinnest runnable slice" logic of `PLAN.md` M2/M3, compressed for the native.builder build:
get every screen and every state rendering against the four bundled fixtures, before any live API call
is required to demo something.

- Run the remaining Builder-agent prompts from `NATIVE-BUILDER-PLAYBOOK.md` §5.2: Job Detail (rich
  fixture `hvac-001`), Job Detail low-information variant (`hvac-004`, Screen 3b), Email Draft panel.
- Deploy both Supabase Edge Functions (`transcribe`, `structure`) per §6.1/§6.2, wired to the **fixture
  path first** — a fixture selection should reach "Ready" with zero external calls before any live
  provider call is attempted.
- Confirm the dashboard's seeded state reads exactly `4 jobs · 11 open actions` with per-row counts
  6 / 1 / 3 / 1, matching the wireframes pasted into the Day-1 prompts.

**Go/no-go:** ✅ Go if all four screens render and the full fixture-backed loop (pick a job → see report →
draft email → copy) works with zero network calls in the browser devtools Network tab. ❌ No-go if any
screen is missing entirely — do not proceed to live wiring on top of an incomplete skeleton; finish the
skeleton first, even if it eats into Day 3.

---

## Day 3 — Aug 5 (Wednesday): Live adapter wiring, structuring prompt install

Mirrors `PLAN.md` M5 (live adapters) — the day the pipeline first talks to real providers.

- Install the structuring system prompt verbatim (`NATIVE-BUILDER-PLAYBOOK.md` §7) into the `structure`
  Edge Function.
- Wire real Speechmatics calls into `transcribe` (submit → poll → fetch, resume-not-resubmit) if V2/V6
  cleared; otherwise the fixture path continues to carry the demo and this becomes a "when a code lands"
  task rather than a blocker.
- Run the four fixture transcripts through the live `structure` function (§8 of the playbook) — first
  pass, not yet the full 3-repetition suite. Look specifically for the `hvac-003` hallucination traps
  (no invented "burnout" or "contactor" finding) and the `hvac-001` critical finding.
- Record the Day-1-baseline-equivalent latency: time a handful of real structuring calls. If any single
  call exceeds 30 seconds, switch `FEATHERLESS_MODEL` to `Qwen/Qwen3-32B` today, before continuing — per
  the escalation rule, this is a model problem, not a timeout problem (`PLAN.md` §4.4, RK-9).

**Go/no-go:** ✅ Go if at least one full live structuring call round-trips successfully and the
`hvac-003` trap check passes. ❌ No-go on `hvac-003` failing (an invented finding) — this is the demo-
credibility check; do not proceed to polish with a known hallucination bug live. Spend the rest of today
fixing the prompt/model choice instead.

---

## Day 4 — Aug 6 (Thursday): Testing pass, audio leg, accessibility

- Run the full Gate A subset (`NATIVE-BUILDER-PLAYBOOK.md` §8) across all four fixtures, 3 repetitions
  each, if the credit/time budget allows; at minimum, run it once each and note anything below the pass
  bar.
- If audio clips were recorded on Day 1 and a Speechmatics key is live, run them through `transcribe` and
  assess real-world accuracy. If disappointing, the guaranteed text-fixture path remains the demo's
  backbone — do not let this become a rabbit hole.
- Accessibility pass: keyboard-only completion of capture → save → email → copy; `prefers-reduced-motion`
  respected; severity badges and the zero-findings/processing dash states are non-color-distinguishable
  (screen-reader labels differ, per UX-SPEC §6).
- Two distinct error states and the warning state (§5.3b) all verified reachable, not just the happy path.

**Go/no-go:** ✅ Go if the core loop is demoable end to end on real providers for at least the "happy
path" fixture, with the error/warning states reachable on demand. ❌ No-go if the app only demos in mock
mode with no live leg working at all — escalate: is this a credential problem (redo V6), a proxy problem
(redo V1/V3), or a model-quality problem (redo the Day 3 escalation)? Diagnose before Day 5 rather than
carrying an unexplained failure forward.

---

## Day 5 — Aug 7 (Friday): Feature-completeness review, hardening

- Walk the FR-1..FR-7 → build-step map (`NATIVE-BUILDER-PLAYBOOK.md` §2) row by row against the actual
  running app. Every row must have something real behind it — a fixture-backed fallback counts, a blank
  screen does not.
- Fix anything found broken. This is the last day new functionality should be attempted — from here on,
  the work is hardening what exists, not adding scope.
- If time is genuinely short, apply the cut order (§9 below) starting from the top, and note in
  `SUBMISSION-CHECKLIST.md` which cuts were taken and why.

**Go/no-go:** ✅ Go if every FR-1..FR-7 row is demonstrably true against the running app (fixture-backed
counts). ❌ No-go if a core-loop row (FR-4, FR-5, FR-6 — schema validation, dashboard, report detail) is
still broken — this is not optional polish, these are the workflow judges will actually see; keep working
this list, do not move to video recording with a broken core loop.

---

## Day 6 — Aug 8 (Saturday): Final build day, publish, key rotation

- Finish any remaining hardening from Day 5's list.
- **Publish** the app (`NATIVE-BUILDER-PLAYBOOK.md` §9 steps 1–2) and verify the public URL in an
  incognito window — the final, not just the Day-1, confirmation of V5.
- If the demo-day Featherless-in-browser fallback (`PLAN.md` §5.2 rung 2) was ever used, **rotate/revoke
  that key now**, immediately after this publish verification — do not wait for judging to finish.
- Do a full dry run of the demo workflow against the published URL, exactly as a judge would experience
  it (cold, no prior session, incognito).

**Go/no-go:** ✅ Go if the published URL, opened cold, completes the full workflow. ❌ No-go if publish
itself fails — this is `PLAN.md` §5.3 V5 branch (b)/(c) territory: retry timeboxed 2 hours via the
native.builder Discord, then escalate to the organizers in writing if publishing is unavailable
entirely. Do not let this slide into Day 7 unresolved.

---

## Day 7 — Aug 9 (Sunday): Buffer

Reserved as slack, per `PLAN.md` §8 M6's own acceptance shape ("reserves Aug 9 as buffer"). Use it for
whichever of the following is actually true this week:

- **If Day 1–6 all landed on schedule:** start recording the demo video today, giving Day 8 room to be a
  true finishing/submission day rather than a race.
- **If anything is still behind:** this is the catch-up day. Apply the cut order (§9) before touching the
  video — a smaller, working demo beats a bigger, broken one.
- **If everything is solid and there's genuine spare time:** run the full 3-repetition Gate A suite
  (`AI-QUALITY.md` §5.2) for a more rigorous quality read, and/or polish the dashboard styling — but only
  after the demo video exists in at least a rough cut.

**Go/no-go:** ✅ Go if, by end of day, either the video is recorded or a clear, time-boxed plan exists for
recording it first thing on Day 8. ❌ No-go (meaning: skip everything else) if the core workflow itself
is still broken — fixing that outranks recording a video of a broken product.

---

## Day 8 — Aug 10 (Monday): Recording + submission

Per `PLAN.md` §8 M6, this day is reserved for **recording + submission** — the last day, with no further
build work planned. If Day 7's buffer wasn't enough and real bugs remain, that is a signal the cut order
(§9) should have been applied earlier, not a reason to keep building today.

**Morning:** finalize/record the ≤3-minute demo video (script from `hackathon/DEMO-SCRIPT.md`, produced
separately by the launch-comms pass once the entry exists). Cover: problem, target user, live workflow
walkthrough, explicit native.builder usage callout (which agents were used, roughly how many credits
spent).

**Midday:** fill in every checkbox in `SUBMISSION-CHECKLIST.md` against the actual published entry and
video. Re-confirm the public URL one more time in a fresh incognito window.

**Afternoon, with buffer before the deadline:** submit on the lablab.ai platform. Re-confirm the
submission account can still edit/attach files, per `ASSUMPTIONS.md`'s credential-preflight table.

**Go/no-go:** ✅ Submitted, with time to spare before the deadline, is the only acceptable end state for
this day. If the deadline is close and something is still missing, submit the **working, honest, smaller**
entry (per the cut order) rather than continuing to chase a feature and risking a missed deadline
entirely — a late or non-submitted entry is worse than a scoped-down one that's in on time.

---

## 9. Cut order (fixed in advance — from `PLAN.md` §8, adapted for the native.builder build)

If any day's go/no-go is a no-go and there isn't time to fully resolve it, cut in this order:

1. **RecordButton** (in-browser audio recording) — upload-only remains the guaranteed path; already the
   documented fallback for V4.
2. **The keyword-baseline comparison / rigorous Gate A statistics** — an internal quality-assurance
   artifact, not a submission requirement. The lighter Gate A subset in `NATIVE-BUILDER-PLAYBOOK.md` §8
   is enough to ship on.
3. **Dashboard styling polish** — keep the design tokens (§5.1 of the playbook) applied; drop further
   visual refinement passes.
4. **The warning-state (§5.3b) visuals** — the two error states and the happy path still work; the
   quieter "flagged but rendered" state can ship visually plainer than spec'd.

**Never cut:** the four fixtures (they are the guaranteed demo input), the schema/guardrail validation
(FR-4 — a malformed report must never render silently), the two distinct error states (transcription
failed vs. malformed output), the "Not determined on this visit" / unclear panel (it is the product's
grounding story made visible, and it is the entire content of one seeded fixture's report), and the core
FR-1..FR-7 loop end to end.
