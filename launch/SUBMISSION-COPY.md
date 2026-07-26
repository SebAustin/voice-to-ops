# SUBMISSION-COPY.md — lablab.ai submission form drafts

Owner: launch-comms. **Drafts only — nothing here is submitted by this pass.** Copy into the lablab.ai
submission form on Day 8 (`hackathon/TIMELINE.md`), after re-checking every `[TODO]` marker against the
actual built entry. Sourced from `hackathon/BRIEF.md`, `ASSUMPTIONS.md`, `hackathon/INTEGRATIONS.md`, and
`hackathon/NATIVE-BUILDER-PLAYBOOK.md` — no claim below goes beyond what those documents actually specify
or what `design/AI-QUALITY.md`'s fixtures actually demonstrate.

**Eligibility reminder carried into every field below:** this repository is pre-window preparation only.
The entry described here is built from scratch inside native.builder during Aug 3–10, 2026
(`hackathon/SUBMISSION-CHECKLIST.md` item 8) — none of this copy should ever be read as describing the
prep-phase prototype.

---

## 1. Problem description (~150 words)

A field service technician or inspector finishes a job — on a roof, in a mechanical room, in gloves —
having found real problems: a cracked heat exchanger, a blocked drain line, a worn belt. The information
that matters most exists for about thirty seconds, spoken out loud on site, and then it has to survive
being remembered, typed into a form back at the van or the office, and turned into something dispatch and
the customer can actually act on. Structured intake forms lose to how people actually communicate in the
field — dictation is faster and more complete than filling in fields, but a voice memo that just sits on
a phone doesn't get anyone dispatched, doesn't tell a customer what's wrong, and doesn't leave a record
anyone can audit later. Voice-to-Ops closes that gap: the technician dictates exactly as they would
anyway, and the app turns that into a validated, structured report — findings by severity, action items,
required parts, and a follow-up email — in under a minute.

*(Word count: ~152)*

---

## 2. Target user (~50 words)

Field service technicians and inspectors who currently lose information because structured forms lose to
dictation on a jobsite — demoed with an HVAC inspector persona reviewing reports on a laptop or tablet
after a visit. The workflow and report schema generalize to any field-service or inspection domain that
runs on dictated site notes, not exclusively HVAC.

*(Word count: ~49)*

---

## 3. How native.builder was used (~150 words, TODO slots for build-week specifics)

The entry was built primarily inside native.builder's chat/build flow: a Product Architect pass first
scoped the four-screen app (dashboard, capture, job detail, email draft) from a written brief before any
code generation, then Builder-agent prompts generated each screen against a pre-specified design-token set
and wireframe layout — including the pipeline stepper, the severity/category/evidence report surface, and
the email draft panel. Because native.builder's generated app is client-only, the two external AI
providers (Speechmatics for transcription, Featherless for report structuring) are called through Supabase
Edge Functions connected via native.builder's own Supabase integration, which holds both provider keys
server-side and sets its own CORS policy — this also carries a per-caller rate limit, since the published
app is an unauthenticated public endpoint in front of two metered accounts.

`[TODO: confirm final agent list actually used — Product Architect / Builder agent / Task Planner — and
note anything prompted vs. manually adjusted, per the actual Day 1–8 build log, not this planned
sequence.]`

`[TODO: state actual credit spend against the 8-credit verification / 35-credit build / 7-credit slack
budget (`hackathon/NATIVE-BUILDER-PLAYBOOK.md` §1), or the $20 Builder-plan spend if that path was taken
(`ASSUMPTIONS.md` A-14).]`

`[TODO: note whether any manual code adjustment happened outside native.builder's own generation, and
disclose it honestly and specifically if so — per the eligibility attestation in
`hackathon/SUBMISSION-CHECKLIST.md`, "primarily native.builder" allows minor manual adjustment but it must
be named, not implied away.]`

*(Word count excluding TODO blocks: ~148)*

---

## 4. External APIs / tools list

Per `hackathon/INTEGRATIONS.md` §5 summary table:

- **Speechmatics** — batch speech-to-text API; transcribes the technician's dictated audio into text.
  Called server-side only, from a Supabase Edge Function (`transcribe`).
- **Featherless AI** — OpenAI-compatible open-model inference (`meta-llama/Llama-3.3-70B-Instruct`,
  fallback `Qwen/Qwen3-32B`); converts the raw transcript into the validated structured report (summary,
  findings, action items, materials, unclear list). Called server-side only, from a Supabase Edge Function
  (`structure`).
- **Supabase Edge Functions** — the server-side proxy layer that holds both provider keys, calls both
  APIs, and sets CORS policy, since the native.builder-generated app itself is client-only.
- **native.builder** (`builder.nativelyai.com` / `beta.nativelyai.com`) — the platform the entry is built
  and published on (Product Architect + Builder agent generation).

`[TODO: if the response_format A/B experiment (`design/AI-QUALITY.md` §2.4) or the Speechmatics JWT path
(V2) changed which exact mechanism is live in the submitted entry, note that here — the list above
reflects the primary design, not necessarily every fallback rung that ended up in use.]`

---

## 5. Elevator pitch (2–3 sentences)

Voice-to-Ops turns a field technician's spoken site note — the thing they'd say anyway, standing on a
roof or in a mechanical room — into a structured, dispatch-ready report in under a minute: findings with
severity and a verbatim quote proving where each one came from, action items with a due window, and a
one-click follow-up email. It's built on an open-model structuring pipeline designed specifically against
this domain's failure modes — no invented findings from a hypothetical or a different job, an explicit
"couldn't determine this" list instead of padding — so what a technician sees back is exactly what they
said, structured, not embellished.
