# Voice-to-Ops — rehearsal video

`voice-to-ops-rehearsal.mp4` is the **rehearsal/pitch cut** for the hackathon submission draft,
not the eligible submission demo. It's a walkthrough of the local Next.js prototype
(`prototype/`, mock mode — zero live provider calls), recorded and assembled entirely with local
tools (Playwright screen recording + macOS `say` narration + `ffmpeg` assembly). The title card and
the closing narration line both say so on screen/in audio.

**The eligible submission demo must be re-recorded against the published native.builder app**
during build week (`hackathon/DEMO-SCRIPT.md`, `hackathon/TIMELINE.md` Day 8) — see "Day-8: re-record
against the live app" below.

## Output

| File | What it is |
|---|---|
| `voice-to-ops-rehearsal.mp4` | Final rehearsal cut. 1920×1080, H.264 + AAC, ~2:13, muxed narration. |
| `build/` | All intermediates (gitignored — regenerate, don't commit). See below. |

## Pipeline

Five scripts, run in order, each idempotent/resumable where regeneration would be wasteful:

1. **`build/scripts/narration-manifest.mjs`** — the 7 narration beats (text + id), sourced from
   `hackathon/DEMO-SCRIPT.md`'s beat-by-beat script, adapted in three places where the original
   text assumes build-week facts that don't exist yet for this take (see inline comments in the
   file): the pipeline-latency line (rewritten to disclose the mock pipeline, since the prototype
   never calls live Speechmatics/Featherless — `prototype/.env.example`'s `MOCK_MODE`), and the
   closing line (rewritten to state the rehearsal framing instead of the unresolved
   `[TODO: credit-usage callout]`).
2. **`build/scripts/make-narration.mjs`** — synthesizes each beat via macOS `say -v Samantha`
   (checked `say -v ?` first; no "Ava"/"Zoe"-class premium voice was installed, Samantha is the
   most natural `en_US` voice present), converts to 48kHz mono PCM WAV, and probes each clip's
   real duration into `build/narration/durations.json`. Skips synthesis if the AIFF/WAV already
   exists — reruns don't regenerate audio that already exists.
3. **`build/scripts/render-cards.mjs`** — renders `build/cards/title.html` and `outro.html` (plain
   HTML/CSS using `design/UX-SPEC.md` §4's design tokens, system-font fallbacks only — no
   webfonts, matching the prototype's own honest "zero webfonts" look) to 1920×1080 PNGs via a
   headless Chromium screenshot.
4. **`build/capture/capture.mjs`** — the screen-capture driver. Launches Chromium via Playwright
   with `recordVideo` at 1920×1080, and drives the real demo path against the running dev server
   (`DEV_SERVER_URL` env var — read the actual port from `npm run dev`'s stdout, it auto-increments
   if 3000 is busy). Follows `prototype/e2e/demo.spec.ts`'s selectors: seed demo jobs → hold for
   the hook → `+ New Job` → `hvac-001` fixture → review panel → `Save Job` → Job Detail (scroll
   findings/evidence/action items) → `Draft Follow-up Email` → `Copy to clipboard` → dashboard →
   `hvac-003` (`#0415`, already seeded) → scroll to the `unclear[]` panel (the hallucination-trap
   proof point) → back to dashboard for the close. Each screen holds for exactly its narration
   beat's spoken duration (read from `durations.json`) plus lead/trail padding, and writes
   **actual** elapsed-time offsets to `build/capture/timings.json` — the assembly step syncs audio
   to those measured offsets, not to planned estimates, so drift from page-load/render latency
   doesn't desync narration from picture.
5. **`build/scripts/assemble.mjs`** — renders the title/outro PNGs into short faded video clips,
   trims/transcodes the screen capture (VP8 → H.264, matched fps/resolution), concatenates
   title → capture → outro, builds one narration audio track (`adelay` per beat at its recorded
   offset + `amix`), and muxes video + audio into the final MP4 with `faststart`.

### Regenerating

```bash
# 1. Start the mock-mode dev server, note the actual port it prints.
cd "prototype" && npm run dev
# → note the printed URL, e.g. http://localhost:3000

# 2. From launch/video/build/scripts:
node make-narration.mjs        # only needed once, or after editing narration-manifest.mjs
node render-cards.mjs          # only needed once, or after editing title.html/outro.html

# 3. From launch/video/build/capture (dev server must be running):
DEV_SERVER_URL=http://localhost:3000 node capture.mjs

# 4. From launch/video/build/scripts:
node assemble.mjs

# Output: launch/video/voice-to-ops-rehearsal.mp4
```

If a narration beat's spoken length drifts noticeably from what the corresponding shot needs
(the task's ~5s drift guideline), re-run `capture.mjs` — it always re-derives its hold durations
from the current `durations.json`, so editing `narration-manifest.mjs` text and re-running
`make-narration.mjs` then `capture.mjs` is enough to re-pace a beat without touching the rest of
the pipeline.

## Quality gate performed on this cut

- `ffprobe`: 1920×1080, H.264 (`yuv420p`, 25fps) + AAC (48kHz mono), duration 132.76s (2:12.76,
  under the 3:00 hard limit and under DEMO-SCRIPT's 2:40 target).
- Spot-checked 5 extracted frames (title card, seeded dashboard, findings/evidence detail on Job
  Detail, the `hvac-003` "Not determined on this visit" panel, outro card) by reading them as
  images — all show the intended UI, not a blank/error screen.
- `volumedetect` sanity check: silence during the title card (~-91 dB, floor noise only) vs.
  audible narration during a spoken beat (~-17 dB mean / -1.8 dB peak) — confirms the narration
  track is actually gated to the beats, not a flat continuous mix.

## Compromises / honesty notes

- **Mock pipeline, not live calls.** The prototype runs zero live provider calls
  (`prototype/.env.example` `MOCK_MODE=true`), so the mock provider resolves the
  Upload→Transcribing→Structuring→Ready stepper almost instantly — there is no real latency to
  "let play out" the way `hackathon/DEMO-SCRIPT.md` describes for the eventual live take. The
  narration for that beat (`n2b-pipeline` in `build/scripts/narration-manifest.mjs`) says so
  explicitly instead of implying a live round-trip happened.
- **A 5th job appears on the closing dashboard shot.** Beat 2 saves a fresh job on top of the 4
  pre-seeded ones (this is what makes the pipeline "driven live, not from cache," per
  DEMO-SCRIPT's pre-load notes) — so the header reads "5 jobs · 17 open actions" by the close, not
  "4 jobs · 11 open actions." This is correct/expected behavior, not a bug; noted here so it isn't
  mistaken for a sync error on review.
- **Title/outro cards use system fonts**, not the "Archivo Expanded / Inter / IBM Plex Mono" stack
  `design/UX-SPEC.md` specifies for the native.builder entry — deliberate, so the rehearsal cut
  doesn't visually imply it's the polished native.builder build.
- **No music/SFX** — task scope excluded licensed assets; narration + a light silence bed only.

## Day-8: re-record against the live app

Once the native.builder entry is published (`hackathon/TIMELINE.md` Day 6+), re-record the
eligible submission demo using **this same script structure**, but:

1. Point `DEV_SERVER_URL` (or a renamed env var) at the published `<project>.nativelyai.app` URL
   instead of the local dev server, opened in a fresh/incognito window
   (`hackathon/DEMO-SCRIPT.md`'s recording-setup notes).
2. Re-check every selector in `capture.mjs` against the actual native.builder-rendered screens —
   this script was written against `prototype/e2e/demo.spec.ts`'s selectors, which
   `hackathon/DEMO-SCRIPT.md` itself warns may not match 1:1 once the real build exists.
3. Restore the `n2b-pipeline` narration line to the original DEMO-SCRIPT wording (claiming a live
   Speechmatics/Featherless call) **only if that take is actually running live calls** — if
   Day 4's real-audio check pushes the recording to the fixture/mock path instead
   (`hackathon/DEMO-SCRIPT.md` §6.3 rung 3), keep the neutral/disclosed phrasing.
4. Replace `n4-close`'s narration and the outro card's `[TODO: live app URL]` /
   `[TODO: credit-usage callout]` placeholders with the real values once known
   (`hackathon/SUBMISSION-CHECKLIST.md` item 6, `launch/SUBMISSION-COPY.md`).
5. Rename the output away from `-rehearsal` (e.g. `voice-to-ops-submission.mp4`) so the two cuts
   are never confused in the submission form.
