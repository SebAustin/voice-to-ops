# Voice-to-Ops — UX Spec

Scope: this spec covers **both** incarnations named in REQUIREMENTS.md — the local Next.js
prototype (demo-path polish only, per NG-4) and the real native.builder (Vite+React) entry
built Aug 3–10. Nothing here assumes Next.js-only primitives (no `next/image`, `next/link`,
server components, middleware). Everything is plain semantic HTML/CSS/React so it transplants
directly into a Vite+React Builder-agent prompt.

Demo persona: HVAC inspector, dictating on a jobsite, reviewing on a laptop/tablet in the van
afterward.

> **Contract note (2026-07-25, PLAN.md ADR-0).** The report schema is `design/AI-QUALITY.md`
> §1.2/§1.7. Severity has **three** values — `critical` / `major` / `minor`. Action items have
> **no owner** and **no absolute due date**; they carry a required `dueWindow` enum. Findings
> carry a required `category` and a required verbatim `evidence` span. The report carries a
> required `unclear[]` array. This document has been reconciled to that contract throughout;
> anything here that still says otherwise is a bug in this file.
>
> **Wireframe-data note (Round 3).** Every number, count and list in the §3 wireframes is
> **fixture-accurate against the four `AI-QUALITY.md` §3 fixtures at their seeded state** — not
> illustrative. This matters because `hackathon/NATIVE-BUILDER-PLAYBOOK.md` pastes these blocks
> verbatim into a Builder-agent prompt, and a wireframe showing counts the data cannot produce
> teaches the agent to build a screen that never matches its own seed. Seed totals: 4 jobs,
> 8 findings, **11 action items (all open)**, 4 materials, 5 `unclear` entries.

---

## 0. Style Direction

**"Work order, not dashboard."** Field-ops software should read like an inspection ticket, not
a SaaS analytics product. Point of view:

- Warm paper background (not stark white), heavy hairline rules, condensed industrial headings,
  monospace for anything that is *data* (timestamps, job IDs, transcript text) — evokes a
  clipboard/inspection-tag aesthetic without literally skeuomorphic textures.
- One loud accent (safety-orange) used sparingly and *only* for primary action + in-progress
  state — everything else is ink-on-paper neutral, so the accent actually means something.
- Severity is a first-class visual language (color + icon + word, never color alone) because
  findings triage is the core job-to-be-done.
- Calm density: real data (multiple findings, action items, materials) fits on screen without
  scrolling forever, but nothing is cramped — 4px spacing scale enforced, not ad hoc padding.

This satisfies ≥4 of the required design-quality qualities: hierarchy through scale contrast
(condensed display type vs. mono data vs. body sans), intentional rhythm (4px scale, not
uniform padding), color used semantically (severity + status only, not decoration), and
designed hover/focus/active states (§7).

---

## 1. Information Architecture & Screen Inventory

Four screens/surfaces, flat hierarchy (no nested navigation beyond one level):

```
Dashboard (/)
 ├─ New Job / Capture (/jobs/new)         → on save, routes to Job Detail
 └─ Job Detail / Report (/jobs/:id)
      └─ Email Draft (slide-over panel, not a route — keeps report visible for context)
```

| # | Screen | Purpose | Entry points |
|---|--------|---------|---------------|
| 1 | **Dashboard** | Job list, open-action-item count, entry to new capture | App root |
| 2 | **New Job / Capture** | Upload/record → pipeline → review structured report → save | Dashboard "+ New Job" |
| 3 | **Job Detail / Report** | Transcript + structured report (findings/actions/materials/unclear), action-item toggling | Dashboard row click; post-save redirect |
| 4 | **Email Draft** (slide-over) | Auto-drafted follow-up email from the structured report, copy to clipboard | "Draft Follow-up Email" button on Job Detail |

No auth, no settings screen, no nested routing (NG-1, NG-2 — keep IA flat, nothing to protect).

---

## 2. User Flows

### 2a. Capture → Transcribe → Structure → Review → Save

```mermaid
flowchart TD
    A[Dashboard] -->|+ New Job| B[Capture screen]
    B --> C{Audio source}
    C -->|Upload file — guaranteed path| D[File selected]
    C -->|Record in-browser — progressive enhancement, feature-detected| D
    D --> E[Pipeline: Uploading]
    E --> F[Pipeline: Transcribing — Speechmatics]
    F --> G[Pipeline: Structuring — Featherless]
    G --> H{Valid schema?}
    H -->|Yes| I[Review: transcript + structured report]
    H -->|No| J[Error: malformed AI output — retry / view raw]
    I --> K[Save Job]
    K --> L[Job Detail]
    J -.retry structuring only.-> G
```

Key rule: **file upload is the guaranteed path on every platform**; the record button is
progressive enhancement — feature-detect `navigator.mediaDevices?.getUserMedia`, hide (not
disable) the record affordance when unsupported, so the capture screen never shows a dead
control. This directly de-risks DEPLOYMENT-CONTEXT.md §2.4 (unverified native.builder audio
recording).

Second key rule: **retry re-runs structuring only.** A transcription that already succeeded is
never re-submitted — the transcript (and, in live mode, the Speechmatics job id) is held so a
retry costs one model call, not a second transcription. See PLAN.md §4.4/§4.7.

### 2b. Dashboard → Job Detail → Action Items

```mermaid
flowchart TD
    A[Dashboard: job list + open-action count] -->|click job row| B[Job Detail]
    B --> C[Findings by severity]
    B --> D[Action items list]
    D -->|toggle checkbox| E[Item marked done — local state]
    E --> F[Dashboard open-action count updates on return]
```

### 2c. Report → Follow-up Email Draft → Copy

```mermaid
flowchart TD
    A[Job Detail] -->|Draft Follow-up Email| B[Email Draft panel slides in]
    B --> C[Subject + body pre-filled from template]
    C -->|edit inline, optional| C
    C -->|Copy to Clipboard| D[Toast: Copied]
    C -->|Close / Esc| A
```

No real send (NG-5) — the only actions are copy and close. The body is rendered by a
deterministic template (`AI-QUALITY.md` §2.5); the optional LLM polish pass is **not built in
the prototype** (PLAN.md §1.1) and is a build-week experiment only.

---

## 3. Wireframes

Desktop-first (primary demo viewport ≥1280px, laptop). Breakpoints noted per screen; the
Next.js prototype only needs to not visibly break below 1024px (demo-path polish per NG-4),
but the native.builder real entry should hold to all four (see §9).

All data shown below is the **seeded state of the four fixtures** (see the wireframe-data note
at the top of this file). Nothing here is invented filler.

### Screen 1 — Dashboard (`/`), seeded state

```
┌──────────────────────────────────────────────────────────────────────┐
│ VOICE-TO-OPS           ▮▮▮ 4 jobs · 11 open actions      [+ New Job] │  ← header, mono counts
├──────────────────────────────────────────────────────────────────────┤
│  JOB                          STATUS      SEVERITY      OPEN ACTIONS │  ← column headers, small caps
│ ──────────────────────────────────────────────────────────────────── │
│  #0417 · Building B rooftop unit 3   ● Ready  ▲ Critical        6    │
│  Tuesday call · Jul 24                                               │
│ ──────────────────────────────────────────────────────────────────── │
│  #0416 · North annex split system    ● Ready  ● Minor           1    │
│  Quarterly PM · Jul 23                                               │
│ ──────────────────────────────────────────────────────────────────── │
│  #0415 · Retail space rooftop        ● Ready  ▲ Major           3    │
│  Poor afternoon cooling · Jul 22                                     │
│ ──────────────────────────────────────────────────────────────────── │
│  #0414 · Callback, site not identified ● Ready  – No findings   1    │
│  Fault not reproduced · Jul 21                                       │
└──────────────────────────────────────────────────────────────────────┘
```

Row-by-row provenance (this is the check that keeps the numbers honest):

| Row | Fixture | Findings | Worst severity | Open actions |
|---|---|---|---|---|
| #0417 | `hvac-001-rtu-critical` | 5 (1 critical, 2 major, 2 minor) | Critical | 6 |
| #0416 | `hvac-002-routine-pm` | 1 (minor) | Minor | 1 |
| #0415 | `hvac-003-hypothetical-trap` | 2 (2 major) | Major | 3 |
| #0414 | `hvac-004-messy-lowinfo` | **0** | **none — see below** | 1 |
| | | **8 total** | | **11 total** |

- Each row = **JobRow** component: job number (mono), title, context line (muted), date, status
  chip, worst-severity badge, open-action count badge (0 renders muted/gray, not hidden).
- Row is a single click/tap target (whole row, not just the title) → Job Detail.
- Sort: newest first, fixed (no sort UI — keep it simple, YAGNI).
- **Severity column, zero-finding jobs (Round 3).** `hvac-004` is a *completed* report with an
  empty `findings[]`, and it is seeded, so this state is on screen from the first paint — it is
  not an edge case. It renders the **`JobRow` no-findings treatment**: an en-dash glyph plus the
  words **"No findings"** in `--color-ink-muted` at `--text-xs`, with **no badge chrome** (no
  pill background, no border) so it reads as an absence rather than a fourth severity level.
  `aria-label="No findings recorded"`. This is deliberately distinct from the **`—` placeholder**
  a `processing` row shows, which means "severity not known yet"; the two must never render
  identically, because "we found nothing" and "we haven't looked yet" are opposite claims about
  the same job. A screen-reader user hears "No findings recorded" versus "Severity pending".
- A fifth row in the `processing` state appears only transiently, while a capture is in flight
  (status chip `◐ Processing`, severity `—`, open actions `—`). It is not part of the seed; the
  processing experience is specified in full on Screen 2.
- Empty state replaces the row list (see §5.1). **The dashboard starts genuinely empty** — the
  four rows above appear only after the explicit "Load demo jobs" action, never by auto-seeding,
  so the empty state is a reachable, demonstrable screen rather than dead code.

**Responsive:** ≥1024px table-like rows as above. <768px collapse to stacked cards: status
chip and severity badge move to a second line under the title; open-action count becomes a
trailing pill on the same line as status.

### Screen 2 — New Job / Capture (`/jobs/new`), showing `hvac-001`

```
┌──────────────────────────────────────────────────────────────────────┐
│ ← Dashboard      NEW JOB                                             │
├──────────────────────────────────────────────────────────────────────┤
│  1. SOURCE                                                           │
│  ┌────────────────────────────┐   ┌───────────────────────────────┐ │
│  │  ⬆  Upload audio file       │   │  ● Record  (00:00)             │ │
│  │  Drop a file or click to    │   │  shown only if mic access is   │ │
│  │  browse. .m4a .wav .mp3     │   │  supported — progressive       │ │
│  └────────────────────────────┘   └───────────────────────────────┘ │
│                                                                        │
│  2. PIPELINE                                                         │
│  ┌──────────┐   ┌──────────────┐   ┌──────────────┐   ┌───────────┐ │
│  │ ✓ Upload  │─→ │ ◐ Transcribing│─→│ ○ Structuring │─→│ ○ Ready   │ │
│  └──────────┘   └──────────────┘   └──────────────┘   └───────────┘ │
│  role="status" aria-live="polite" — this row IS the demo money shot  │
│                                                                        │
│  3. REVIEW  (appears once pipeline reaches "Ready")                  │
│  ┌─ Transcript ───────────────┐  ┌─ Structured report ─────────────┐│
│  │ mono, scrollable            │  │ Summary                         ││
│  │ "Okay so this is uh, this   │  │ ▲ Findings 5                    ││
│  │  is the Tuesday call at     │  │   1 critical · 2 major · 2 minor││
│  │  the Building B rooftop..." │  │ Action items 6                  ││
│  │                             │  │ Materials 3 · Unclear 0         ││
│  └─────────────────────────────┘  └──────────────────────────────────┘│
│                                            [Discard]   [Save Job →]   │
└──────────────────────────────────────────────────────────────────────┘
```

- Counts are `hvac-001`'s gold exactly: 5 findings (1 critical / 2 major / 2 minor), 6 action
  items, 3 materials, `unclear` empty. **`Unclear 0` here and "Nothing outstanding." on Screen 3
  are the same fact rendered twice** — a report with a full set of findings that still admits
  nothing was left undetermined. `hvac-003` and `hvac-004` are the fixtures that populate that
  array; see the note under Screen 3.
- Section 1 and 2 are always visible; section 3 mounts only after the pipeline reaches
  `ready` or `error` (no empty review panel flashing before there's data).
- **Upload** is the primary, always-visible card. **Record** card only renders after feature
  detection resolves true; while detection is pending, neither card shows a loading spinner —
  upload alone renders first, record fades in if available (no layout jump for the guaranteed
  path).
- Save is disabled until schema validation passes; a failed validation replaces section 3 with
  the error state (§5.3) and offers **Retry structuring** (re-runs structuring only, not
  re-upload and not re-transcription) and **View raw output** (collapsible, mono, for debugging
  — useful during build week too).

**Responsive:** ≥1024px two source cards side by side, two review columns side by side.
<768px: everything stacks single-column, pipeline stepper switches from horizontal chain to a
vertical list (icon + label per row) so step labels never truncate.

### Screen 3 — Job Detail / Report (`/jobs/:id`), showing `hvac-001` at seeded state

```
┌──────────────────────────────────────────────────────────────────────┐
│ ← Dashboard  #0417 · Building B rooftop unit 3 [Draft Follow-up Email]│
│ Tuesday call · Jul 24, 2026 · ● Ready                                │
├───────────────────────────┬────────────────────────────────────────┤
│ TRANSCRIPT                 │ SUMMARY                                │
│ mono, collapsible,         │ prose, 2–4 sentences                   │
│ default collapsed on       ├────────────────────────────────────────┤
│ mobile, open on desktop    │ FINDINGS (5)              [by severity]│
│                             │ ▲ CRITICAL   safety                    │
│                             │   Cracked primary heat exchanger cell… │
│                             │   ❝There's a crack in the heat…❞       │
│                             │ ▲ MAJOR      mechanical                │
│                             │   Inducer motor dry bearing noise…     │
│                             │   ❝making a noise I don't love…❞       │
│                             │ ▲ MAJOR      water_drainage            │
│                             │   Condensate line partially blocked…   │
│                             │   ❝the condensate line on the same…❞   │
│                             │ ▸ +2 more, minor severity              │
│                             ├────────────────────────────────────────┤
│                             │ ACTION ITEMS (6 open)                  │
│                             │ ☐ Replace the cracked heat exchanger…  │
│                             │   ⏱ Immediate                          │
│                             │ ☐ Send the customer a quote…           │
│                             │   ⏱ Within 24 hours                    │
│                             │ ☐ Inspect the inducer motor bearing…   │
│                             │   ⏱ This week                          │
│                             │ ☐ Flush the blocked condensate line…   │
│                             │   ⏱ This week                          │
│                             │ ☐ Clean or replace the flame sensor…   │
│                             │   ⏱ Next visit                         │
│                             │ ☐ Fit the missing cover screw…         │
│                             │   ⏱ Next visit                         │
│                             ├────────────────────────────────────────┤
│                             │ MATERIALS (3)                          │
│                             │ Heat exchanger assembly        1 each  │
│                             │ Flame sensor                           │
│                             │ Condensate trap fitting        2 each  │
│                             ├────────────────────────────────────────┤
│                             │ NOT DETERMINED ON THIS VISIT           │
│                             │ Nothing outstanding.                   │
└───────────────────────────┴────────────────────────────────────────┘
```

- **All six action items render unticked**, because that is the seeded state, and the header
  therefore reads `(6 open)` — matching the `6` in the #0417 dashboard row exactly. Ticking one
  moves the header to `(5 open · 1 done)` and the dashboard row to `5`; the done variant
  (strikethrough, muted, `☑`) is specified in §7 **ActionItemRow** and is not drawn here, so
  this block cannot drift out of sync with the seed data it depicts.
- **`hvac-001`'s `unclear[]` is empty**, so this screen shows the UnclearPanel *empty state*:
  the heading plus "Nothing outstanding." The panel still renders — that is the point of it.
  For the populated case see `hvac-003` (2 entries: unlocated refrigerant leak, padlocked
  economizer) and `hvac-004` (3 entries, on a report with zero findings, where this panel is the
  entire content of the screen).
- Left column (transcript) is reference material — visually quieter (mono, muted-ink,
  collapsible). Right column is the actionable structured report — this ordering keeps the
  eye on findings/actions, not the raw transcript, matching the actual job-to-be-done.
- Findings are grouped by severity, **critical and major always expanded**, **minor collapsed
  by default** under the "+2 more, minor severity" disclosure (`hvac-001` has exactly 2 minor
  findings: the carboned flame sensor and the missing disconnect cover screw).
- **Every finding shows its `category`** as a small mono chip beside the severity badge
  (`safety`, `electrical`, `refrigerant`, `airflow`, `mechanical`, `controls`,
  `water_drainage`, `structural`, `other`) and its **`evidence` span** as a quoted, muted mono
  line under the description. The evidence quote is the visible proof the report is grounded in
  what was actually said — a headline feature, not a debug affordance, and the thing a judge
  should notice.
- **Action items show `dueWindow`** as a labelled chip (§8 label table), never an invented
  date. There is no owner — assignment is a dispatcher action that does not exist in this
  scope, and the model is not permitted to guess one.
- Action item checkbox is the only interactive control on this screen besides the email
  button — no inline editing (out of scope, keep it simple).

**Responsive:** ≥1024px two-column as above. <768px single column, transcript becomes a
collapsed `<details>`-style panel above the report, closed by default (report is priority).

### Screen 3b — Job Detail for a low-information report (`hvac-004`)

The same screen, seeded, showing why the UnclearPanel is not optional:

```
│ FINDINGS (0)                                                        │
│ No findings recorded on this visit.                                 │
│─────────────────────────────────────────────────────────────────────│
│ ACTION ITEMS (1 open)                                               │
│ ☐ Schedule a return visit while the reported fault is present…      │
│   ⏱ Next visit                                                      │
│─────────────────────────────────────────────────────────────────────│
│ MATERIALS (0)      No materials logged.                             │
│─────────────────────────────────────────────────────────────────────│
│ NOT DETERMINED ON THIS VISIT (3)                                    │
│ · The site and unit were not identified in the dictation.           │
│ · The reported fault could not be reproduced; the equipment was      │
│   running normally on arrival.                                      │
│ · A noise was heard once but stopped and could not be repeated.     │
```

Without the bottom section this screen is three empty states and a single checkbox — it reads
as a broken render rather than as the honest result it is. With it, it reads as a technician
saying "I looked, here's what I couldn't determine", which is the product's whole grounding
argument made visible.

### Screen 4 — Email Draft (slide-over panel)

```
                                          ┌───────────────────────────┐
                                          │ FOLLOW-UP EMAIL        ✕  │
                                          ├───────────────────────────┤
                                          │ To      [ site.contact@… ]│
                                          │ Subject [ Follow-up: ... ]│
                                          │ ┌─────────────────────────┐│
                                          │ │ Body (editable,         ││
                                          │ │ pre-filled from the     ││
                                          │ │ deterministic template) ││
                                          │ └─────────────────────────┘│
                                          │            [Copy to clipboard]│
                                          └───────────────────────────┘
```

- Slides in from the right, ≤480px wide on desktop, full-width sheet on mobile (from bottom).
  Chosen over a modal because the report stays visible/scrollable behind it (or, on mobile, is
  one tap away) — email drafting is a "reference the report while editing" task, not a
  blocking decision.
- Focus moves to the panel's first field on open; `Esc` and the `✕` both close and return
  focus to the "Draft Follow-up Email" button that opened it.
- "Copy to clipboard" is the single terminal action (no send — NG-5). Success = inline toast
  **inside the panel**, not a page-level toast, so it's visible even mid-scroll.

---

## 4. Design Tokens

CSS custom properties — portable as-is into a Next.js `globals.css` and into a native.builder
Builder-agent prompt ("use these exact custom properties in `index.css`").

### 4.1 Color

```css
:root {
  /* Surfaces */
  --color-bg: #F5F3EE;           /* page background — warm paper, not white */
  --color-bg-inset: #EDEAE2;     /* zebra rows, inset panels */
  --color-surface: #FFFFFF;      /* cards */
  --color-border: #D8D3C7;       /* hairline rules */
  --color-border-strong: #1C1B19;/* heavy dividers, table header underline */

  /* Ink */
  --color-ink: #1C1B19;          /* primary text — 15.5:1 on --color-bg */
  --color-ink-muted: #55524A;    /* secondary text — 7.0:1 on --color-bg */
  --color-ink-inverse: #F5F3EE;  /* text on dark/accent fills */

  /* Accent (safety-orange — primary action + in-progress only) */
  --color-accent: #E8590C;       /* icons, borders, focus ring — 3.6:1 vs white (non-text) */
  --color-accent-strong: #B54708;/* button fill w/ white text — 5.8:1, AA text-safe */
  --color-accent-tint: #FDEEE3;  /* accent-tinted backgrounds */

  /* Status (job / pipeline) */
  --color-status-pending: #8A8577;
  --color-status-processing: var(--color-accent-strong);
  --color-status-ready: #1E7A4C;
  --color-status-error: #B3261E;

  /* Severity (findings — schema enum is exactly: critical | major | minor) */
  --color-severity-critical-bg: #FDE7E4;
  --color-severity-critical-text: #7A1B0D;
  --color-severity-critical-border: #C4361B;

  --color-severity-major-bg: #FDEEDB;
  --color-severity-major-text: #7A3E05;
  --color-severity-major-border: #C9700A;

  --color-severity-minor-bg: #E7EEF3;
  --color-severity-minor-text: #1F4A66;
  --color-severity-minor-border: #4A7C99;

  /* Feedback */
  --color-success: #1E7A4C;
  --color-danger: #B3261E;
  --color-link: #1F5FAD;
}
```

**Three severity triples, matching the three-value enum exactly.** A fourth triple would be
dead CSS. (`major` reuses the amber values previously labelled `high`; `minor` reuses the blue
values previously labelled `low`; the yellow `medium` triple was deleted when the enum narrowed
— see PLAN.md ADR-0.) The zero-findings row treatment (§3 Screen 1) intentionally uses **no**
severity token — it is `--color-ink-muted` text, so it can never be mistaken for a severity.

Contrast verified via WCAG relative-luminance formula: ink/bg = 15.5:1, ink-muted/bg = 7.0:1,
accent-strong+white text = 5.8:1 (AA text), accent+white = 3.6:1 (AA non-text/UI-component
only — never use bare `--color-accent` as a text-bearing button fill). Severity `-text` on
`-bg` pairs are dark-on-light-tint (≈7–9:1 range); re-verify with a contrast tool as final QA
before ship, same as any hand-picked palette.

### 4.2 Typography

Two families + one mono, three total (within the "max two font families unless justified"
budget — the mono is the justified exception: it's semantic, marking *data* vs. *prose*, not
decoration).

```css
:root {
  --font-display: "Archivo Expanded", "Barlow Condensed", system-ui, sans-serif; /* headings, job IDs, screen titles */
  --font-body: "Inter", system-ui, -apple-system, sans-serif;                    /* body, labels, buttons */
  --font-mono: "IBM Plex Mono", "JetBrains Mono", ui-monospace, monospace;        /* transcript, timestamps, counts, job numbers */

  --text-xs: 0.75rem;   --leading-xs: 1rem;     /* 12/16 — chip labels, timestamps */
  --text-sm: 0.875rem;  --leading-sm: 1.25rem;  /* 14/20 — secondary text, table meta */
  --text-base: 1rem;    --leading-base: 1.5rem; /* 16/24 — body */
  --text-md: 1.125rem;  --leading-md: 1.75rem;  /* 18/28 — findings/action item text */
  --text-lg: 1.375rem;  --leading-lg: 1.75rem;  /* 22/28 — card/section titles */
  --text-xl: 1.75rem;   --leading-xl: 2.25rem;  /* 28/36 — screen titles */
  --text-2xl: 2.25rem;  --leading-2xl: 2.5rem;  /* 36/40 — dashboard job count stamp */

  --weight-regular: 400;
  --weight-medium: 500;
  --weight-semibold: 600;
  --weight-display: 700; /* headings only, always --font-display */
}
```

**Font loading differs by incarnation, deliberately:**

- **Local prototype — no webfonts at all.** The named families stay first in each stack, so a
  developer who happens to have them installed sees the intended design, but nothing is ever
  fetched *or* self-hosted; in practice the prototype resolves to `system-ui` / `ui-monospace`.
  Rationale: the prototype's hard gate is **zero network calls** (NFR-2), and self-hosting
  `.woff2` subsets is an hour of setup producing artifacts nobody carries into build week;
  NG-4 exempts the prototype from the production typography bar. **Consequence to accept:** the
  local demo looks less distinctive than the real entry, so demo-video screenshots must come
  from the native.builder entry, not the prototype.
- **native.builder entry — load the real families.** `font-display: swap`; preload only the
  body regular weight and display semibold; mono loads lazily (it is only needed once a
  transcript renders). This is where the typographic point of view has to actually land,
  because this is what judges see.

### 4.3 Spacing, Radius, Elevation, Motion

```css
:root {
  /* Spacing — 4px base scale */
  --space-1: 0.25rem;  /* 4px  — icon-to-label gaps */
  --space-2: 0.5rem;   /* 8px  — chip padding */
  --space-3: 0.75rem;  /* 12px — compact card padding */
  --space-4: 1rem;     /* 16px — default component padding */
  --space-5: 1.5rem;   /* 24px — card gaps, section padding */
  --space-6: 2rem;     /* 32px — section-to-section */
  --space-7: 3rem;     /* 48px — screen top padding */
  --space-8: 4rem;     /* 64px — screen max vertical rhythm */

  /* Radius — mostly sharp, industrial (not soft/bubbly) */
  --radius-sm: 2px;    /* inputs, buttons */
  --radius-md: 4px;    /* cards, panels */
  --radius-lg: 8px;    /* the email slide-over panel corner (mobile sheet) */
  --radius-pill: 999px;/* status chips, severity badges */

  /* Elevation — flat aesthetic; shadows reserved for overlays only */
  --shadow-sm: 0 1px 2px rgba(28, 27, 25, 0.08);   /* dropdowns, tooltips */
  --shadow-md: 0 4px 12px rgba(28, 27, 25, 0.12);  /* toasts */
  --shadow-panel: -8px 0 24px rgba(28, 27, 25, 0.18); /* email slide-over */

  /* Motion */
  --duration-fast: 120ms;
  --duration-normal: 200ms;
  --duration-slow: 320ms;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0ms;
    --duration-normal: 0ms;
    --duration-slow: 0ms;
  }
}
```

Animate only `transform`, `opacity` (pipeline step transitions, panel slide-in, toast
enter/exit) — never `width`/`height`/`top`/`left` per house performance rules.

---

## 5. States

Every screen is specified for the states below — this is not optional polish, it's the demo's
actual content (a pipeline that only shows "happy path" isn't credible for a judged
"Application of Technology" criterion).

### 5.1 Empty (no jobs yet)

Dashboard, first run. **This is the genuine first-run state** — the job store starts empty and
is never auto-seeded, so this screen is always reachable and is asserted by the E2E smoke.

```
┌──────────────────────────────────────────────────────────────────────┐
│                                                                        │
│                    No jobs yet.                                       │
│         Dictate a site note and get a structured report               │
│                  in under a minute.                                   │
│                                                                        │
│                    [ + Start your first job ]                         │
│                        Load demo jobs                                 │
│                                                                        │
└──────────────────────────────────────────────────────────────────────┘
```

Microcopy: **"No jobs yet."** / **"Dictate a site note and get a structured report in under a
minute."** / primary button: **"Start your first job"** (not a redundant generic "New Job" —
this CTA does double duty as onboarding) / secondary ghost link: **"Load demo jobs"**, which
seeds the four fixture jobs on demand. **"Reset demo data"** (header overflow, shown only on a
non-empty dashboard) clears the store back to genuinely empty and returns to this screen — so
the demo is re-runnable from a true zero state in one click.

### 5.2 Processing (the money shot)

Pipeline stepper on the Capture screen, 4 steps, each with four renderable states:

| Step | pending | active | done | error |
|---|---|---|---|---|
| Upload | `○ Upload` gray | `◐ Uploading…` accent, pulsing dot (disabled if reduced-motion → static ring) | `✓ Upload` success green | `✕ Upload failed` danger red |
| Transcribing | `○ Transcribing` gray | `◐ Transcribing…` accent | `✓ Transcribed` success | `✕ Transcription failed` danger |
| Structuring | `○ Structuring` gray | `◐ Structuring…` accent | `✓ Structured` success | `✕ Structuring failed` danger |
| Ready | `○ Ready` gray | — | `✓ Ready` success, whole row gets a subtle success-tinted left border | — |

Microcopy under the stepper updates per active step (mono, small): `"Uploading audio…"` →
`"Transcribing with Speechmatics…"` → `"Structuring report with Featherless…"` → `"Report
ready."` This line is the `aria-live="polite"` region (§6) — it is what a screen reader user
hears in place of watching the visual stepper.

Because structuring p50 is >10 s (`AI-QUALITY.md` §5.3), the stepper shows **determinate step
progress**, never a bare spinner, and the structuring step additionally shows an elapsed-seconds
counter in mono after 8 s so a long call reads as "working", not "hung". If a retry fires, the
step label becomes `"Structuring… (retrying)"` so the extra wait is explained rather than
mysterious.

### 5.3 Error

Two distinct, separately-worded errors per FR-4 (never silently coerce malformed output):

- **Transcription failed** (Speechmatics adapter error/timeout):
  Title: **"Transcription failed."**
  Body: **"We couldn't get a transcript from that audio. Check the file and try again, or
  switch to a text fixture."**
  Actions: `[Retry]` `[Choose different file]`

- **Malformed AI output** (Featherless response fails schema validation twice):
  Title: **"The structured report didn't come back in the expected format."**
  Body: **"This is a validation error, not a lost transcript — your transcript is safe.
  Retry structuring, or view the raw model output below."**
  Actions: `[Retry structuring]` `[View raw output ▾]` (collapsible mono block — genuinely
  useful for debugging prompt/schema drift during build week, not just a demo prop).

Both render as an inline `role="alert"` panel replacing the stepper's "Ready" slot — never a
silent fallback to a partially-filled report.

### 5.3b Warning (report renders, but flagged)

A third, quieter state that must not be confused with the two errors: the report validated but
a grounding check failed (`AI-QUALITY.md` O-7/O-8), or output PII was redacted (O-10), or a
`dueWindow` was auto-corrected (O-9). The report renders normally, plus:

- per-finding **"Unverified quote"** badge (outline, `--color-status-error`, never a fill),
- report-level banner **"Some findings could not be matched to the transcript."**,
- corrected due windows carry a small `⚠` with the tooltip/`aria-label` "Adjusted to match the
  severity rule."

### 5.4 Success

Post-save toast on Job Detail: **"Job saved."** (auto-dismiss 4s, also closeable). Post-copy
toast inside the email panel: **"Copied to clipboard."** Both use `--color-success` left
border + checkmark icon, `role="status"`, `aria-live="polite"`.

---

## 6. Accessibility (WCAG 2.1 AA)

- **Color contrast**: all text/background pairs in §4.1 meet 4.5:1 (normal text) or 3:1
  (large text ≥24px/19px-bold, and non-text UI components like focus rings/icon-only
  buttons). `--color-accent` (bare) is restricted to non-text uses for this reason — see the
  note in §4.1.
- **Severity/status never color-only**: every severity badge and status chip pairs color with
  an icon (▲ critical, ▲ major, ● minor) *and* the severity word. Critical and major share the
  ▲ glyph deliberately — they are both "attention" classes and are separated by the word and
  the color, while minor takes ●; no state is ever distinguishable by color alone. Status uses
  ✓/◐/○/✕. The zero-findings row treatment is text-only and carries no color meaning at all.
  A grayscale screenshot of the dashboard must still be fully legible.
- **Absence vs. unknown must be distinguishable non-visually.** A `Ready` job with no findings
  exposes `aria-label="No findings recorded"`; a `processing` job exposes
  `aria-label="Severity pending"`. Never let both collapse to a bare "dash".
- **Keyboard navigation**: full task completion without a mouse.
  - Dashboard: `Tab` moves row to row (rows are `<a>`/button-role, not `<div onClick>`);
    `Enter`/`Space` opens Job Detail.
  - Capture screen: logical order = source cards → pipeline stepper (not focusable, it's a
    status region) → review panel → Discard/Save.
  - Email panel: focus trapped inside while open (standard dialog pattern); `Tab`/`Shift+Tab`
    cycle within it; `Esc` closes; focus returns to the invoking button on close.
  - Action-item checkboxes: native `<input type="checkbox">` + `<label>`, never a custom
    div-based checkbox without keyboard handling.
  - The minor-severity disclosure and the transcript collapse are native `<details>`/`<summary>`
    or a button with `aria-expanded` — never a click-only div.
- **Focus order** matches visual/DOM reading order on every screen (no CSS-only reflow that
  breaks tab order); focus never gets lost after an async state change (e.g., after Save,
  focus moves to the Job Detail screen's `<h1>`).
- **Focus visible**: every interactive element gets a 2px `--color-accent` outline with 2px
  offset on `:focus-visible` (not `:focus`, to avoid mouse-click outline noise) — contrast
  vs. adjacent surfaces checked at 3.6:1 minimum (non-text component threshold).
- **ARIA for the pipeline** (the money shot must be screen-reader legible, not just pretty):
  container `role="status" aria-live="polite" aria-atomic="true"`; each step exposes its
  state via `aria-label` (e.g. `"Transcribing, in progress"`, `"Upload, complete"`) rather
  than relying on icon glyphs alone. Error state upgrades the region's urgency by pairing it
  with a separate `role="alert"` panel (assertive), since a pipeline failure needs to
  interrupt, not politely queue.
- **Touch targets**: minimum 44×44px for every tappable control (checkboxes get an expanded
  invisible hit-area via padding, not just the visual 16px box; row click targets span full
  row height, not just the text).
- **Reduced motion**: `prefers-reduced-motion: reduce` collapses all durations to 0 (§4.3) —
  the pipeline stepper still changes state instantly (no pulsing/spinning), the email panel
  appears without a slide transition, toasts appear without fade.
- **Forms**: every input (email panel's To/Subject/Body, capture's file input) has a
  programmatically associated `<label>`; validation errors use `aria-describedby` pointing at
  inline error text, plus `role="alert"` for newly-appearing errors.
- **Semantic HTML first**: `<header>`/`<main>`/`<nav aria-label="...">` skeleton on every
  screen; table-like job list is a real `<table>` (or ARIA `role="table"` grid if a card
  layout is used responsively) with proper header cells, not a bare div grid.

---

## 7. Component Specs

| Component | Variants | States | Content guideline |
|---|---|---|---|
| **Button** | primary (accent-strong fill), secondary (outline, ink), ghost (text-only), danger (red fill) | default / hover (8% darken) / `:focus-visible` (accent outline) / active (4px inset shadow) / disabled (50% opacity, `aria-disabled`) / loading (spinner replaces label, label kept for SR via `aria-busy`) | Verb-first labels: "Save Job", "Retry structuring", "Copy to clipboard" — never bare "OK"/"Submit" |
| **SeverityBadge** | **critical / major / minor — exactly three, one per enum value** | static (no interactive state) | Always icon + word: "▲ Critical" — never a bare color dot |
| **CategoryChip** | one per `Finding.category` value (9) | static | Mono, lowercase, muted — it is metadata, not a headline. Renders the raw enum value (`water_drainage`) so it matches the schema a judge may be shown alongside |
| **EvidenceQuote** | — | static / truncated over 200 chars with "show full quote" | `❝{evidence}❞` in muted mono beneath the finding description. This is the grounding proof; never hide it behind a toggle |
| **StatusChip** | draft / processing / ready / error | static; `processing` gets a subtle pulse (respects reduced-motion) | "Ready" not "Complete" (matches pipeline step 4 label) |
| **PipelineStepper** | 4-step horizontal (desktop) / vertical (mobile) | pending / active / done / error per step (§5.2) | See §5.2 exact copy; elapsed counter after 8 s on the structuring step; "(retrying)" suffix on retry |
| **JobRow** | table row (desktop) / card (mobile) | default / hover (bg-inset) / focus-visible / **no-findings** (Ready + `findings.length === 0`: severity cell renders "– No findings", muted, no badge chrome, `aria-label="No findings recorded"`) / **severity-pending** (processing: "—", `aria-label="Severity pending"`) | Title = inspection subject, not "Job #0417" alone — number is secondary/mono. The two dash-like states above must never render identically |
| **FindingCard** | grouped by severity | default / expanded / collapsed (**minor-severity group only**) / unverified-quote warning | Reading order: description (what) → severity badge (how bad) → category chip (what kind) → evidence quote (the proof) |
| **ActionItemRow** | open / done | default / hover / focus-visible / done (strikethrough text, muted, `☑`) | "[Imperative action] ⏱ [due-window label]" — **no owner, no absolute date, no empty-state dashes** |
| **MaterialsTable** | — | default / empty ("No materials logged.") | Item, quantity, unit — quantity right-aligned mono. When `quantity`/`unit` are absent the cells are **blank**, never "—", "0", or "N/A" (mirrors the schema's omit-don't-guess rule) |
| **UnclearPanel** | — | default / empty ("Nothing outstanding.") | Renders `unclear[]` under "Not determined on this visit". Always present on a report; carries the whole screen on a low-information report (§3 Screen 3b) |
| **TranscriptPanel** | inline (desktop) / collapsible `<details>` (mobile) | default / loading (skeleton lines) / empty | Mono font signals "verbatim," distinguishing it from the structured prose report |
| **EmailDraftPanel** | slide-over (desktop) / bottom sheet (mobile) | opening / open / closing; field-level default/focus/error | See §3 Screen 4 copy |
| **Toast/InlineAlert** | success / error / warning | entering / visible / exiting | Short, declarative: "Job saved.", "Copied to clipboard.", "Transcription failed." |
| **EmptyState** | dashboard-empty / findings-empty / materials-empty / unclear-empty | static | Always pairs a plain-language explanation with a next action, never just "No data" |

---

## 8. Microcopy Reference

| Context | Copy |
|---|---|
| Dashboard empty state title | "No jobs yet." |
| Dashboard empty state body | "Dictate a site note and get a structured report in under a minute." |
| Dashboard empty state primary CTA | "Start your first job" |
| Dashboard empty state secondary | "Load demo jobs" |
| Dashboard reset control | "Reset demo data" |
| Dashboard header stat | "{n} jobs · {n} open actions" |
| **Job row, Ready with zero findings** | **"– No findings"** (muted, no badge; SR: "No findings recorded") |
| **Job row, still processing** | **"—"** (SR: "Severity pending") |
| New Job CTA | "+ New Job" |
| Pipeline step 1 | "Uploading audio…" |
| Pipeline step 2 | "Transcribing with Speechmatics…" |
| Pipeline step 3 | "Structuring report with Featherless…" |
| Pipeline step 3, retry | "Structuring report with Featherless… (retrying)" |
| Pipeline step 4 | "Report ready." |
| Transcription error title | "Transcription failed." |
| Transcription error body | "We couldn't get a transcript from that audio. Check the file and try again, or switch to a text fixture." |
| Schema error title | "The structured report didn't come back in the expected format." |
| Schema error body | "This is a validation error, not a lost transcript — your transcript is safe. Retry structuring, or view the raw model output below." |
| Grounding warning, per finding | "Unverified quote" |
| Grounding warning, report level | "Some findings could not be matched to the transcript." |
| Due-window auto-correction | "Adjusted to match the severity rule." |
| Save success toast | "Job saved." |
| Copy success toast | "Copied to clipboard." |
| Due window — `immediate` | "Immediate" |
| Due window — `within_24h` | "Within 24 hours" |
| Due window — `within_7d` | "This week" |
| Due window — `next_visit` | "Next visit" |
| Action items header, all open | "ACTION ITEMS ({n} open)" |
| Action items header, some done | "ACTION ITEMS ({n} open · {m} done)" |
| Findings, minor disclosure | "+{n} more, minor severity" |
| Findings empty | "No findings recorded on this visit." |
| Materials empty | "No materials logged." |
| Unclear section title | "Not determined on this visit" |
| Unclear empty | "Nothing outstanding." |
| Email panel title | "Follow-up email" |

There is deliberately **no** "Unassigned" and **no** "No due date" microcopy: `owner` does not
exist in the schema and `dueWindow` is required, so neither empty case is reachable. If either
string reappears in an implementation, the implementation has drifted from the contract.

---

## 9. Native.builder Portability Notes

REQUIREMENTS.md FR-12 requires every prototype capability mapped to a native.builder build
step; this section is what the playbook should quote directly.

- **Quote §3 wireframes verbatim as Product Architect prompt input.** Each ASCII block in §3
  is written as a component-level layout description precisely so it can be pasted into a
  native.builder prompt as prose (e.g. *"Job Detail screen: two-column layout, left column is
  a collapsible monospace transcript panel; right column stacks Summary → Findings grouped by
  severity, each with a category chip and a quoted evidence line → Action Items with checkboxes
  and a due-window chip → Materials table → Not determined on this visit"*) without translation
  work. **These blocks are contract-accurate as of ADR-0** — three severities, no owner, no
  absolute dates — **and data-accurate as of Round 3**: every count matches the seeded fixture
  it depicts, so the agent cannot learn a screen its own seed data can never produce.
- **§4 tokens become the design-system prompt appendix.** Hand the Builder agent the literal
  CSS custom-property block in §4.1–4.3 and instruct it to define these in `index.css` /
  Tailwind theme config before generating components — this keeps native.builder's output from
  defaulting to a generic template look (per the anti-template policy) and guarantees the two
  incarnations look consistent. Note the §4.2 split: the prototype ships no webfonts, the
  native.builder entry does.
- **§5/§7 states become acceptance criteria, not just visuals.** When prompting the Builder
  agent for the Capture screen, explicitly enumerate the 4-state pipeline table (§5.2), the two
  distinct error copy blocks (§5.3) and the separate warning state (§5.3b) — an unqualified
  "build a processing screen" prompt will only produce the happy path.
- **The `unclear[]` panel and the evidence quote are not optional.** A prompt that omits them
  produces a screen that looks broken on a low-information report (§3 Screen 3b, one of the four
  demo fixtures) and quietly discards the product's grounding story. Prompt for both by name.
- **Prompt for the zero-findings row treatment explicitly.** One of the four seeded jobs has no
  findings; a Builder agent left to its own devices will either render a blank cell or invent a
  fourth "None" severity badge. Both are wrong — §7 JobRow specifies the muted text treatment
  and the two distinct `aria-label`s.
- **Audio capture fallback is a hard constraint on the prompt, not an implementation detail.**
  Per DEPLOYMENT-CONTEXT.md §2.4/§4 (risk #3), always prompt for the **UploadDropzone first,
  RecordButton second, explicitly conditional on feature detection** — never prompt "build a
  voice recorder" alone, since native.builder's `MediaRecorder` support is unverified and a
  missing fallback would strand the whole capture flow if it fails on Day 1.
- **No Next.js-only concepts anywhere in this spec** — no `<Image>`, no file-system routing
  assumptions, no server components/actions, no middleware. All four screens are describable
  as plain React components with client-side state, which is exactly what a Vite+React
  Builder-agent output produces. The only structural rethink needed for native.builder is
  routing (Next's file-based routes → a router library or simple state-based view-switching —
  flag this explicitly in the Builder agent prompt for screen navigation).
- **Slide-over panel (Screen 4) has no native.builder-specific risk** — it's a standard
  absolutely-positioned/fixed panel with a backdrop, buildable with plain CSS transforms; no
  portal/dialog library dependency required, which sidesteps any uncertainty about what UI
  libraries ship in native.builder's Vite template.
- **Open design risk to flag in the playbook**: if native.builder's data layer ends up being
  Supabase (per DEPLOYMENT-CONTEXT.md §2.6) rather than in-memory/local state, the Job
  Detail→Dashboard "open action count updates on return" flow (§2b) needs to be re-verified
  against whatever refetch/realtime pattern Supabase's client library encourages — don't
  assume the local-state assumption baked into this spec transfers unchanged.

---

## Summary

Four screens (Dashboard, New Job/Capture, Job Detail/Report, Email Draft slide-over), three
core flows (capture→review→save, dashboard→detail→actions, report→email→copy), one deliberate
industrial "work-order" style direction with a single accent color used only for primary
action + in-progress states, and a token set (color/type/space/radius/motion) expressed as
portable CSS custom properties. The report surface renders **every** field the schema defines —
including `category`, the verbatim `evidence` quote, the `dueWindow` chip and the `unclear[]`
panel — because a field with no UI surface is a field the demo cannot show and nobody has an
incentive to get right. Every screen is specified across empty / processing / error / warning /
success states, and every count in every wireframe is fixture-accurate against the seeded data
(4 jobs, 8 findings, 11 open action items, 4 materials, 5 unclear entries). The 4-step pipeline
stepper (§5.2) is the demo's centerpiece and is fully specified down to per-step ARIA labels.
Accessibility target is WCAG 2.1 AA with computed contrast ratios for the core ink/bg/accent
pairs (§4.1, §6). Two flagged open risks: (1) severity tint-pair contrast ratios beyond the two
worked examples should get a final automated check before ship, and (2) if native.builder's real
entry adopts Supabase for persistence, the dashboard's open-action-count refresh behavior needs
re-validation against that data layer, not assumed identical to the prototype's local-state
version.
