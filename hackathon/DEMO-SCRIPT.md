# DEMO-SCRIPT.md — Voice-to-Ops, ≤3-minute demo video

> **This file resolves the ⚠ OPEN item in `hackathon/SUBMISSION-CHECKLIST.md`, checklist item 3
> (≤3-minute demo video).** That checklist marked `DEMO-SCRIPT.md` as intentionally not-yet-produced
> (`hackathon/BRIEF.md` §5, note under item 3) because a shot list needs real screens to reference. This
> version is written against the spec that will produce those screens (`design/UX-SPEC.md` §3,
> `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §5) and the fixtures that will populate them
> (`design/AI-QUALITY.md` §3). **Before recording, re-check every beat below against the actual published
> native.builder app** — screens should match, but this script was written before the entry existed, per
> `hackathon/BRIEF.md`'s own sequencing note.

Owner: launch-comms. Runs on: the **native.builder-published app** (Day 8, `hackathon/TIMELINE.md`), not
the local Next.js prototype — see "Prototype vs. real entry" below for exactly where the two differ.

Total run time target: **2:40**, leaving ~20s of buffer under the 3:00 hard limit for pacing drift during
actual recording (pauses, a slightly slower click, a re-take of one line). Do not use the full 3:00 as the
target — a script timed to the wire will overrun once a human reads it out loud.

---

## Before you record

**Recording setup**

- Screen capture at 1920×1080 or 1440p, browser window maximized, no bookmarks bar, no dev tools visible.
- Use the **published native.builder URL** (`hackathon/SUBMISSION-CHECKLIST.md` item 1), opened in a
  fresh/incognito window exactly as a judge would see it — this also re-verifies V5 one more time for free.
- Zoom browser text to 110–125% if recording at 1440p+ so findings/evidence text is legible on a
  compressed video export.
- Have a second, muted tab open on `hvac-003`'s job (pre-loaded, see below) so beat 3 doesn't need a
  fresh pipeline run — see "pre-load state" below.
- Audio: record narration separately (cleaner levels) and mix in post, or use a good external mic live —
  do not rely on a laptop's built-in mic over pipeline sound if the pipeline stepper has any audio cue.

**When to pre-load state (do this before hitting record, not live)**

- **Dashboard**: click "Load demo jobs" once, before recording, so beat 2 opens on the seeded 4-job
  dashboard rather than the empty state. (The empty state is a real, good screen — but it is not part of
  this script; if you want to show it, that is a separate B-roll shot, not in the 2:40 cut.)
- **hvac-003**: also click into the `#0415` job once before recording and let it fully render, then
  navigate back to the dashboard. This lets beat 3 open directly on a rendered report instead of waiting
  out a second pipeline run on camera — the pipeline "money shot" is beat 2's job, not beat 3's.
- Reset the `hvac-001` job (or use a second fresh "Load demo jobs" pass) so beat 2's capture flow is
  driven live, not from cache — the pipeline stepper (Uploading → Transcribing → Structuring → Ready) is
  the one moment in the video that must look and feel live, not staged.

**If something fails live during the actual recording**

- **Pipeline stalls / a live provider call is slow or errors**: this is exactly what
  `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §6.3 rung 3 (the pre-computed pipeline) exists for. Cut to a
  second take recorded against the fixture/mock path — same screens, same copy, zero external calls,
  indistinguishable to a viewer. Do not narrate "normally this would..." over a broken screen; re-record
  the beat clean.
- **A finding's evidence text is hard to read on camera**: pause on the Job Detail screen for an extra
  beat before continuing narration — this is a pacing fix, not a re-shoot.
- **The malformed-output error state appears unexpectedly**: this is actually a legitimate, spec'd screen
  (`design/UX-SPEC.md` §5.3) — if it happens once, you may choose to keep it and narrate it as "and here's
  what happens if the model output doesn't validate" instead of cutting, since it's honest proof FR-4
  works. Only cut and re-take if it derails the timing.

---

## Prototype vs. real entry — what's different on camera

This script is written against **the native.builder entry**, not the local Next.js prototype in
`prototype/`. Two things a viewer would notice if the wrong build were on screen:

- **Typography and web fonts.** The prototype ships zero webfonts (`prototype/README.md`, `design/UX-SPEC.md`
  §4.2) and resolves to system fonts — it deliberately looks plainer. The native.builder entry loads the
  real "Archivo Expanded / Inter / IBM Plex Mono" stack. **Record only from the native.builder entry** —
  screenshots or clips from the prototype would look visibly generic next to it and should never appear in
  the video.
- **Live vs. mock pipeline calls.** The prototype never calls a real provider (NFR-2, zero network calls).
  The native.builder entry may show a real Speechmatics/Featherless round-trip (if Day 1–3 verification
  cleared) or the fixture-backed path (§6.3 rung 3) if it didn't. Either is honest to show — **do not
  claim "live API call" in narration unless it actually is one on the take being used**; if recording
  against the fixture path, the neutral phrasing below ("the pipeline") stays accurate either way and
  needs no edit.

---

## Beat-by-beat script

### Beat 1 — Hook: the problem (0:00–0:15, 15s)

**On screen:** Cold open on the published app's dashboard, already loaded (not the empty state — see
pre-load notes). Hold for a beat before narration starts, or open on a plain title card with the app name
if a title card is part of the edit.

**Narration:**

> "A field technician finishes an HVAC inspection, and now has to turn forty-five minutes of notes,
> findings, and next steps into a written report — usually typed up later, from memory, back at the
> office. Voice-to-Ops turns the dictation they'd give anyway into a structured, dispatch-ready report in
> under a minute."

**Timing note:** this is the only beat with no interaction on screen — keep it to a single held shot so
it doesn't eat into beat 2's budget.

---

### Beat 2 — The workflow: capture → transcribe → structure → review → email (0:15–1:55, 100s)

This is the core of the video and the "meaningful end-to-end workflow" checklist item
(`hackathon/SUBMISSION-CHECKLIST.md` item 2) — it must actually run on screen, not be described.

**0:15–0:25 (10s) — Start a new job**

*On screen:* Click "+ New Job." Land on the Capture screen. Select/upload the `hvac-001` audio fixture
(or the pre-transcribed text fixture if the audio leg wasn't cleared in build week — see TODO below).

*Narration:*

> "Here's a real inspection dictation — a rooftop HVAC unit, recorded on a jobsite."

**0:25–0:55 (30s) — The pipeline (the money shot)**

*On screen:* The 4-step pipeline stepper runs: Upload → Transcribing (Speechmatics) → Structuring
(Featherless) → Ready. Let the stepper's real timing play out on screen — don't cut around it. If
structuring takes past 8 seconds, the elapsed-seconds counter should be visible (this is a designed
"working, not hung" cue — showing it is a feature, not a delay to hide).

*Narration:*

> "It's transcribed with Speechmatics, then an open model on Featherless structures it into a typed
> report — findings, severities, action items — no manual form-filling."

**0:55–1:30 (35s) — The structured report**

*On screen:* Once "Ready," the review panel shows the transcript alongside the structured summary. Save
the job, land on Job Detail (`#0417`). Scroll to show: the critical finding (cracked heat exchanger) with
its severity badge, category chip, and — pause here — the quoted evidence line underneath it. Show 1–2
more findings, then the action items list with `dueWindow` chips (Immediate / Within 24 hours / This
week).

*Narration:*

> "The model found a cracked heat exchanger — flagged critical, tagged safety — and it shows exactly
> which words in the dictation it's grounded in. Every finding carries that evidence quote. Action items
> get a due window instead of a guessed date, because that's something the dictation can actually
> support."

**1:30–1:55 (25s) — Follow-up email draft**

*On screen:* Click "Draft Follow-up Email." Panel slides in with subject/body pre-filled. Scroll the body
briefly to show it mirrors the report (findings, action items, materials). Click "Copy to clipboard,"
show the in-panel toast.

*Narration:*

> "One click drafts the follow-up email straight from the report — no retyping the findings, no second
> AI call, just a template rendering the same data you just saw. Copy, and it's ready to send."

---

### Beat 3 — The intelligence proof point: the hallucination trap (1:55–2:25, 30s)

This is the "Originality" and "Application of Technology" proof point
(`hackathon/BRIEF.md` §4) — show restraint, not just capability.

**On screen:** Navigate to the pre-loaded `#0415` job (`hvac-003`). Show the report: 2 findings only
(undercharged system, cottonwood-packed coil). Scroll to the "Not determined on this visit" panel and
hold on it.

**Narration:**

> "This dictation also mentions what *would* happen if the compressor ran another month, and a
> completely different job the tech did that morning. The report doesn't invent findings from either one
> — a hypothetical isn't a finding, and another site isn't this report. What it *can't* determine — like
> an economizer it couldn't get access to — goes here, in an explicit 'not determined' list, instead of
> being guessed at."

**Timing note:** the point of this beat is the *absence* of two findings a weaker pipeline would invent
(a "compressor burnout" and a "faulty contactor," per `design/AI-QUALITY.md` §3.3) — the narration should
name what's *not* there, since a viewer can't see an absence on their own without being told what to look
for.

---

### Beat 4 — Close (2:25–2:40, 15s)

**On screen:** Return to the dashboard, hold on the full 4-job seeded view for the last few seconds.

**Narration:**

> "Voice-to-Ops — built for field service technicians and inspectors, on native.builder, with
> Speechmatics and Featherless doing the transcription and structuring. [TODO: one-line credit-usage /
> agent callout once build week's actual native.builder usage is known — see SUBMISSION-COPY.md]."

---

## Timing summary

| Beat | Content | Duration | Cumulative |
|---|---|---|---|
| 1 | Hook — the problem | 0:15 | 0:15 |
| 2 | Full workflow (capture → pipeline → report → email) | 1:40 | 1:55 |
| 3 | Hallucination-trap proof point (`hvac-003`) | 0:30 | 2:25 |
| 4 | Close (target user, stack, native.builder callout) | 0:15 | 2:40 |

**Total: 2:40**, ~20s under the 3:00 limit.

---

## TODO markers — build-week facts this script cannot state yet

- **`[TODO: live URL]`** — the published `<project>.nativelyai.app` URL is not known until Day 6
  (`hackathon/TIMELINE.md`). Not narrated in the video itself, but needed for the video's description/caption
  and the submission form.
- **`[TODO: actual pipeline latency]`** — the "let the stepper's real timing play out" instruction in
  beat 2 assumes real Day-3 latency numbers aren't yet known; `design/AI-QUALITY.md` §5.3 / `PLAN.md` §4.4
  put structuring's p50 above 10s, with an 8s elapsed-counter cue designed for exactly that — but the
  *actual* observed latency on demo day (real API, not the prep-phase estimate) should be checked against
  this script's 30s budget for beat 2's pipeline shot before recording. If real latency runs long, either
  trim narration elsewhere or cut to the fixture path (§6.3 rung 3) for a predictable, on-time take.
- **`[TODO: audio vs. text fixture]`** — beat 2 assumes the `hvac-001` audio clip (recorded Day 1,
  `ASSUMPTIONS.md` A-13) transcribes acceptably through a live Speechmatics call. If Day 4's real-audio
  accuracy check (`hackathon/TIMELINE.md` Day 4) is disappointing, use the pre-transcribed text fixture
  input instead — the pipeline stepper and everything downstream is identical either way.
- **`[TODO: credit/agent-usage callout]`** — beat 4's closing line references "how it was built" per
  `hackathon/SUBMISSION-CHECKLIST.md` item 6; the actual agents used (Product Architect, Builder agent,
  Task Planner) and rough credit spend are only known once build week runs — fill in from the real
  Day 1–8 log, not from `hackathon/NATIVE-BUILDER-PLAYBOOK.md`'s planned budget.
- **`[TODO: confirm hvac-003's job number/row]`** — beat 3 assumes `hvac-003` seeds as dashboard row
  `#0415` per `design/UX-SPEC.md` §3's wireframe-data note; re-confirm against the actual built app before
  recording, since row numbering is implementation detail, not a schema guarantee.
