// Narration beats for the Voice-to-Ops REHEARSAL cut.
//
// Source of truth for beat content: hackathon/DEMO-SCRIPT.md. Lines are
// reused verbatim where the script itself says they need no edit for the
// fixture/mock path ("the neutral phrasing below stays accurate either way").
// Lines are adapted where DEMO-SCRIPT explicitly assumes build-week facts
// (native.builder URL, live provider calls, credit-usage callout) that do
// not exist yet during this rehearsal recording — see the inline notes.
//
// `id` also becomes the audio filename stem. `voice` matches the system
// voice picked after checking `say -v ?` (Samantha: natural en_US voice
// present on this machine; no "Ava"/"Zoe" voice was installed).
export const VOICE = "Samantha";

export const BEATS = [
  {
    id: "n1-hook",
    text:
      "A field technician finishes an HVAC inspection, and now has to turn forty-five minutes of notes, findings, and next steps into a written report, usually typed up later, from memory, back at the office. Voice-to-Ops turns the dictation they'd give anyway into a structured, dispatch-ready report in under a minute.",
  },
  {
    id: "n2a-new-job",
    text: "Here's a real inspection dictation: a rooftop HVAC unit, recorded on a jobsite.",
  },
  {
    // Adapted: DEMO-SCRIPT's original line claims a live Speechmatics /
    // Featherless round-trip. This rehearsal runs the prototype's mock
    // pipeline (NFR-2, zero live network calls) — the CRITICAL FRAMING
    // requirement means this line must not claim a live call happened on
    // this take. Names the intended architecture, then discloses mock mode.
    id: "n2b-pipeline",
    text:
      "In the live version, Speechmatics transcribes it, then an open model on Featherless structures it into findings, severities, and action items, no manual form-filling. This rehearsal is running the prototype's mock pipeline: same shape, no live calls yet.",
  },
  {
    id: "n2c-report",
    text:
      "The model found a cracked heat exchanger, flagged critical, tagged safety, and it shows exactly which words in the dictation it's grounded in. Every finding carries that evidence quote. Action items get a due window instead of a guessed date, because that's something the dictation can actually support.",
  },
  {
    id: "n2d-email",
    text:
      "One click drafts the follow-up email straight from the report: no retyping the findings, no second AI call, just a template rendering the same data you just saw. Copy, and it's ready to send.",
  },
  {
    id: "n3-trap",
    text:
      "This dictation also mentions what would happen if the compressor ran another month, and a completely different job the tech did that morning. The report doesn't invent findings from either one: a hypothetical isn't a finding, and another site isn't this report. What it can't determine, like an economizer it couldn't get access to, goes here, in an explicit \"not determined\" list, instead of being guessed at.",
  },
  {
    // Adapted: drops the native.builder / real-provider claim (not true of
    // this take) and the unresolved "[TODO: credit-usage callout]" line;
    // replaces both with the rehearsal framing the task requires.
    id: "n4-close",
    text:
      "That's Voice-to-Ops, built for field service technicians and inspectors. This has been a rehearsal walkthrough of the prototype. The eligible submission demo will be re-recorded against the live native.builder app, running real Speechmatics and Featherless calls, during build week.",
  },
];
