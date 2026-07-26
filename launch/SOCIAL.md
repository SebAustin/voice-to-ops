# SOCIAL.md — LinkedIn post draft (Voice-to-Ops / AI Factory Native.builder Hackathon)

Owner: launch-comms. **Draft only.** This post is not published, scheduled, or sent by any agent or tool
in this pipeline. It is meant to be posted **manually, by the user, only after the entry has been
submitted** on lablab.ai (`hackathon/TIMELINE.md` Day 8) — posting before submission risks disclosing
build details ahead of judging, and posting is, per this agent's guardrails, always a gated human action.

Grounded in `hackathon/BRIEF.md`, `hackathon/INTEGRATIONS.md`, and `design/AI-QUALITY.md` — no metric or
capability below is invented; where a build-week fact isn't known yet (the live URL), it's a placeholder,
not a guess.

One platform only, per this task's scope — no X/thread/short-video variants requested.

---

## LinkedIn post (paste-ready once the placeholder is filled in)

```
Spent the last week building "Voice-to-Ops" for the AI Factory — Native.builder Hackathon.

The problem: a field service technician finishes an inspection and has real findings — a cracked heat
exchanger, a blocked drain line — that exist for about thirty seconds as spoken words on a jobsite, and
then have to survive being remembered and typed up later. Structured intake forms lose to how people
actually talk in the field. A voice memo that just sits on a phone doesn't get anyone dispatched.

So the app does the retyping instead: a technician dictates their site note, Speechmatics transcribes it,
and an open model on Featherless structures it into a validated report — findings by severity, each one
with a verbatim quote showing exactly where it came from, action items with a due window instead of a
guessed date, and a one-click follow-up email. If the model can't determine something, it says so in an
explicit list, instead of padding the report with a plausible-sounding guess.

Built primarily inside native.builder — Product Architect scoped the four screens before any code
generation, then the Builder agent generated them against a specified design system. Both providers sit
behind Supabase Edge Functions, since the generated app itself is client-only and neither API should ever
have its key sitting in a browser bundle.

What I learned: the actual hard problem wasn't the transcription or even the structuring — it was writing
a schema and prompt that make a model *not* invent things. No owner field it could hallucinate a name
into, no absolute date it would have to guess at, a required verbatim evidence quote per finding, and an
explicit place to say "I don't know." Designing for restraint turned out to matter more than designing
for capability.

Demo: [TODO: paste published native.builder URL]
Demo video: [TODO: paste demo video link once recorded/uploaded]

#nativebuilder #aihackathon #speechmatics #featherless
```

---

## Notes for the human before posting

- Fill in both `[TODO]` placeholders (live URL, video link) before pasting anywhere.
- Post only after the lablab.ai submission is confirmed in (`hackathon/SUBMISSION-CHECKLIST.md` fully
  ticked) — this keeps the public post consistent with what was actually judged, not a work-in-progress
  claim.
- If native.builder's actual agent usage or credit spend differs materially from "Product Architect
  scoped... Builder agent generated" once build week runs, adjust that paragraph to match reality before
  posting — this draft describes the planned sequence from `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §4–§5,
  not a confirmed build-week log.
- No fabricated engagement numbers, no named beta customers, no "revolutionary" language — kept
  deliberately plain per the house quality bar.
