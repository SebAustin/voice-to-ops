# PLAN — Voice-to-Ops (AI Factory / Native.builder Hackathon prep)

Owner: solo. Date: 2026-07-25. Window: Aug 3–10 2026. Status: **Round 3** (post-PASS documentation cleanup).
Companions: `REQUIREMENTS.md`, `ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md`, `design/UX-SPEC.md`,
`design/AI-QUALITY.md`.

**Precedence rule.** Where this plan and a companion doc disagree, this plan records the decision and the
losing option is *edited out* of the other doc in the same revision — a contradiction left standing in two
files is a defect, not a nuance. The sweep covers **all five** companion docs; Round 3 closed the gap
where `design/AI-QUALITY.md` had been left out of it (see Revision log).

---

## 1. Problem, goals, and what "done" means now

**Problem.** A field-service technician finishes an inspection on a roof, in gloves, and the useful
output of that visit — what's broken, how bad, what to order, what to chase — exists only as speech.
Structured forms lose to dictation on a jobsite, so the data arrives as a voice memo and dies there.

**Product.** Dictate the site note → Speechmatics transcribes → an open model on Featherless converts
the transcript into a *validated typed report* (summary, findings with severity + category + a verbatim
evidence span, action items with a due window, materials, and an explicit `unclear[]`) → dashboard of
jobs and open actions → one-click follow-up email draft. Persona: HVAC inspector.

**This repo is not the entry.** Eligibility (C-1) requires the submission be built inside
native.builder during Aug 3–10. Two deliverables *now*, both pre-window:

| # | Deliverable | Definition of done |
|---|---|---|
| A | `prototype/` — throwaway Next.js app, mock-first | REQUIREMENTS **SC-1, SC-2, SC-3, SC-4, SC-5, SC-8, SC-11** all pass; `npm run lint && npm run typecheck && npm run test && npm run build` exits 0; zero network calls; zero keys; `ASSUMPTIONS.md` A-12 attestation present and true |
| B | `hackathon/` — 6 planning docs | REQUIREMENTS SC-6, SC-7, SC-9, SC-10 all pass; readable standalone by a judge |

The prototype's job is to **retire risk**, not to be good software. Every hour spent on it must pay
back as a decision build week no longer has to make: the schema, the prompt, the guardrails, the
screens, the secrets topology, the failure copy.

### 1.1 Non-goals

Inherited from REQUIREMENTS §3: no auth (NG-1), no database (NG-2), no deploy or hosting/CI config
(NG-3, NFR-9), no production a11y/perf/visual bar — UX-SPEC is followed for the *demo path* only (NG-4),
no email sending (NG-5), no wholesale port into native.builder (NG-6), no spend or promo-code redemption
(NG-7), no app code under `hackathon/` (NG-8). Additionally out of scope for this plan, stated so nobody
half-builds them:

- **The LLM email-polish pass is not built.** The follow-up email is *always* the deterministic template.
  `EMAIL_POLISH` does not exist in the prototype's env contract, there is no `/api/polish` route, and
  there is no baseline for it. It is a build-week experiment owned by `AI-QUALITY.md` §2.5 — which now
  carries a scope note saying so — and nothing more.
- **No webfonts** — see UX-SPEC §4.2. The prototype resolves to system stacks; the real entry loads the
  named families. This is what keeps "zero network calls" literally true.
- Multi-user, realtime/streaming transcription (batch only), audio recording as a *required* path
  (progressive enhancement only), i18n, and any observability backend beyond stdout + JSON result files.

---

## 2. Live environment facts (probe log)

Rule: nothing expensive-to-be-wrong gets designed on an assumption that a cheap call could have
settled. Probes below were run without credentials and at zero cost.

| # | Probed | Method | Finding | Design consequence |
|---|---|---|---|---|
| P1 | Featherless model catalogue | `GET https://api.featherless.ai/v1/models` (unauth, free) — recorded in AI-QUALITY §0, re-confirmed against featherless.ai model pages | `meta-llama/Llama-3.3-70B-Instruct` exists, class `llama33-70b`, ctx 32768, $0.65/$0.75 per 1M. `Qwen/Qwen3-32B` $0.102/$0.493. `mistralai/Mistral-Small-3.2-24B-Instruct-2506` $0.05/$0.08 | Default `FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct` (**not** the 8B that DEPLOYMENT-CONTEXT §1.2 used to carry — an 8B will not hold this schema). Qwen3-32B is the pre-agreed fallback if latency or JSON reliability disappoints |
| P2 | Featherless `/v1/chat/completions` params | featherless.ai/docs | `response_format` / `json_schema` **absent** from documented params. `seed`, `temperature`, `top_p`, `max_tokens`, `stop`, `chat_template_kwargs` documented. Native tool-calling only on Kimi-K2 + Qwen3 | Schema-in-prompt is the **primary** strategy, not constrained decoding. `response_format` is a scheduled Day-1 A/B (AI-QUALITY §2.4), never a dependency |
| P3 | Featherless token counting | featherless.ai/docs | `POST /v1/tokenize` exists | Prompt size is measured, not estimated, before the Day-1 baseline |
| P4 | Speechmatics batch API shape | docs.speechmatics.com batch guide | `POST /v2/jobs` multipart (`data_file` + JSON `config`); poll `GET /v2/jobs/{id}`; fetch `GET /v2/jobs/{id}/transcript?format=…`. Rate limit 10 jobs/s | The live `Transcriber` is a **submit → poll → fetch** adapter, not one request. Job ids are therefore first-class state, which is what makes §4.7's resume-don't-resubmit rule possible |
| P5 | **Speechmatics browser auth** | docs.speechmatics.com authentication + `@speechmatics/auth` npm | Speechmatics officially supports **short-lived JWT temporary keys** minted server-side from the long-lived key (`ttl` 60–3600 s), documented for the *realtime WebSocket* path | Materially changes the build-week fallback: even without a proxy, Speechmatics has a sanctioned client-side pattern. **Open:** whether batch `/v2/jobs` accepts a JWT — Day-1 item V2 |
| P6 | Featherless browser auth | featherless.ai/docs + search | **No** temporary-key / browser-auth mechanism found; no published CORS policy | Featherless **must** be proxied server-side. This asymmetry with P5 is what decides §5 |
| P7 | Zod version semantics | zod.dev/v4 changelog | In Zod 4 `.strict()` is **legacy** (works, warns); current API is `z.strictObject()`. `z.number().int()` → `z.int()`. `ctx.addIssue({ code: "custom" })` still valid | AI-QUALITY §1.7's snippet compiles but on the legacy path. `src/lib/report/schema.ts` ports it to `z.strictObject()` / `z.int()` at transcription time, semantics identical. A note under §1.7 there now records the port so it reads as deliberate, not drift |
| P8 | Next.js current stable | nextjs.org July 2026 security release | 16.2.11 = Active LTS (July 2026 App Router + Server Actions CVEs patched); 15.5.21 = Maintenance LTS | Pin `next@^16.2.11`. Never scaffold onto a canary |
| P9 | Supabase key model | supabase.com/docs | Legacy `anon`/`service_role` deprecated end-2026 → `sb_publishable_…` / `sb_secret_…`. Edge Function secrets via `supabase secrets set`; functions set their own CORS headers | Build-week proxy uses `sb_secret_…` **inside the function only**; the browser holds `sb_publishable_…`. Edge Functions solve key exposure *and* CORS in one move |
| P10 | native.builder capabilities & limits | DEPLOYMENT-CONTEXT §2 (docs fetched previously) | Vite+React output only; backend services out of scope; Supabase/GitHub/OpenRouter/AI-ML-API integrations; `environment-variables`/`secrets`/`api` doc pages 404. Free plan = **50 one-time credits, 1 project**, 80 msg/hr, **no version revert** | Secrets strategy in §5 is primary + fallback + Day-1 test, never an assumption. **The 1-project limit means there is no free scratch project**, and the missing revert is a second reason to prefer the $20 tier (A-14) — both reshape §5.3 |

**Probes NOT yet run, each with a scheduled owner and a fallback:**

| Unprobed | Why not now | When | Fallback if it fails |
|---|---|---|---|
| Local toolchain (`node -v`, `npm -v`, registry reach, disk) | This planning pass has no shell | **M0, first 10 min** — exact commands and pass criteria in §8 | Node <20.9 → install via nvm; registry blocked → stop and resolve before any other work |
| A real authenticated Featherless completion | No key exists (C-2, A-1); redeeming early violates NG-7 | **Aug 3, ≤$0.05** | Structuring stays mock; model swap to Qwen3-32B is one env var |
| A real Speechmatics batch job (+ whether a job can be cancelled/deleted) | Same | **Aug 3, one ≤60 s clip** (V2) | Text-fixture path is the guaranteed demo input; audio becomes optional |
| Speechmatics/Featherless CORS from a browser origin | Needs a deployed origin, which needs native.builder, which is ineligible pre-window | **Aug 3 (V3)** | Supabase Edge Function proxy — the primary design anyway |
| Audio realism of the four fixtures | Requires the user's own voice and a key to transcribe; both blocked pre-window | **Aug 3 afternoon** (ASSUMPTIONS A-13) | Text fixtures carry the demo; audio is a bonus leg |

---

## 3. ADR-0 — the structuring contract (decision)

**Decision: `design/AI-QUALITY.md` §1.2/§1.7 is the single authoritative schema.**

Why it wins over the FR-3 sketch: every deviation removes a place where the model can invent content a
customer will read. `owner` invites a hallucinated person's name (also PII); `dueDate` requires date
arithmetic that is deterministic code's job; four severities split `low`/`medium` on a distinction with no
dispatch consequence, making the field both unreproducible and ungradeable; required `evidence` makes
grounding mechanically checkable (`isEvidenceGrounded`); `unclear[]` gives the model a legal home for "I
don't know", the cheapest way to stop it padding a thin transcript. The FR-3 sketch has no compensating
advantage.

**Knock-on edits — all applied, none deferred.** A contract change that leaves stale copy in a spec is
worse than no change, because `hackathon/NATIVE-BUILDER-PLAYBOOK.md` (M6) pastes UX-SPEC §3 and §4
*verbatim* into a Builder-agent prompt: a stale wireframe would reintroduce a removed field, with a
person's name in it, into the actual competition entry.

| # | Location | Was | Now |
|---|---|---|---|
| 1 | `REQUIREMENTS.md` FR-3 | 4 severities, `owner?`, `dueDate?` | AI-QUALITY contract + changelog |
| 2 | `REQUIREMENTS.md` FR-6 | "structured report" (vague) | names `category` / `evidence` / `dueWindow` / `unclear[]` as must-render |
| 3 | UX-SPEC §3 Screens 1 & 2 | "● Low", "(2 critical, 1 low)" | "● Minor"; counts now fixture-exact (see the Round-3 rows below) |
| 4 | UX-SPEC §3 Screen 3 wireframe | `"Replace condenser coil — J. Alvarez / due Jul 28"` — **a person's name and an absolute date, i.e. exactly the two fields the schema deleted, sitting in the block M6 pastes into a prompt** | due-window chips; no owner; category chips and evidence quotes added |
| 5 | UX-SPEC §3 Screen 3 bullets | "critical/high always expanded, low collapsed", "+2 more, low severity" | "critical and major expanded, minor collapsed", "+2 more, minor severity" |
| 6 | UX-SPEC §4.1 | 4 severity token triples incl. a yellow `medium` | 3 triples; `high`→`major` (amber kept), `low`→`minor` (blue kept), `medium` deleted as dead CSS |
| 7 | UX-SPEC §6 | "▲ critical/high, ● medium/low" | "▲ critical, ▲ major, ● minor" + a note that the shared glyph is acceptable because color **and** word both differ |
| 8 | UX-SPEC §7 | SeverityBadge 4 variants; FindingCard "collapsed (low-severity group only)"; ActionItemRow "— [Owner or 'Unassigned'] — due [date]" | 3 variants; "minor-severity group only"; "[action] ⏱ [due-window label]"; new **CategoryChip**, **EvidenceQuote**, **UnclearPanel** rows |
| 9 | UX-SPEC §8 | "Action item, no owner → Unassigned"; "Action item, no due date → No due date" (**an impossible state** — `dueWindow` is required) | both deleted; replaced by the four due-window labels plus a note that either string reappearing means the implementation drifted |
| 10 | `DEPLOYMENT-CONTEXT.md` §1.2 | 8B model default; single `MOCK_MODE` | 70B default; per-provider precedence; `MAX_LLM_CALLS_PER_SESSION`; no `EMAIL_POLISH` |
| 11 | **`AI-QUALITY.md` §1.1, §2.5, §5.3, §7** *(Round 3)* | an open "update REQUIREMENTS or reject" action; a live-looking `EMAIL_POLISH` spec; a superseded "45 s client timeout"; unticked checklist items already done | action marked **RESOLVED**; polish carries a scope note ("build-week experiment, not implemented"); timeout table restated to §4.4's budget; completed checklist items ticked |
| 12 | **UX-SPEC §3 wireframe data** *(Round 3)* | invented counts (7 open actions, a job with `unclear` entries copied from a different fixture, 6-open header over a list with one ticked) | every count fixture-exact: 4 jobs, 8 findings, **11 open actions**, 4 materials, 5 unclear; plus a new **Screen 3b** for the zero-finding report |

**Fields need surfaces.** `category`, `evidence` and `unclear[]` had no UI anywhere, and fixture
`hvac-004` is *by design* zero findings / zero materials / three `unclear` entries — it would have
rendered as a near-blank screen that looks like a bug rather than the graceful-degradation showcase it
is. UX-SPEC Screen 3 specifies a **"Not determined on this visit"** section (rendered even when empty), a
category chip, and the evidence quote as a headline element; Screen 3b shows the low-information case end
to end. A schema field with no surface is a field nobody has an incentive to get right.

---

## 4. Prototype architecture

### 4.1 Component map and data flow

```mermaid
flowchart TD
  subgraph BROWSER["Browser — UNTRUSTED (no secrets ever)"]
    CAP["Capture screen<br/>UploadDropzone / RecordButton / PipelineStepper"]
    STORE["jobStore — in-memory + localStorage mirror<br/>starts EMPTY, seeded only on demand"]
    DASH["Dashboard"]
    DET["Job Detail + EmailDraftPanel"]
  end

  subgraph SERVER["Next.js Route Handlers — TRUSTED (holds keys)"]
    RT["POST /api/transcribe"]
    RS["POST /api/structure"]
    ENV["env.ts — Zod-validated config, fail-fast"]
    GI["Input guardrails I-1..I-6 (guardrails.ts)"]
    GO["Output guardrails: O-11 then O-1..O-5, then O-9, O-10, O-7, O-8"]
  end

  subgraph ADAPTERS["Provider adapters (interface + 2 impls each)"]
    TM["MockTranscriber"]
    TL["SpeechmaticsTranscriber<br/>submit / poll / fetch, resumable"]
    SM["MockStructurer — returns fixture.gold verbatim"]
    SL["FeatherlessStructurer<br/>max 2 model calls per request<br/>httpClient.ts enforces I-7 session cap"]
  end

  subgraph EXT["External — UNTRUSTED responses"]
    SPX["Speechmatics /v2/jobs"]
    FTH["Featherless /v1/chat/completions"]
  end

  CAP -->|"audio file, fixtureId, or resume jobId"| RT
  RT --> GI --> TM
  GI --> TL --> SPX
  RT -->|"transcript + speechmaticsJobId"| CAP
  CAP -->|"transcript text"| RS
  RS --> GI2["I-1..I-5 on transcript"] --> SM
  GI2 --> SL --> FTH
  SL --> GO
  SM --> GO
  GO -->|"Ok(report, warnings) or Err(StructuringError)"| CAP
  CAP -->|"Save Job"| STORE
  STORE --> DASH
  STORE --> DET
  DET -->|"pure fn, no network, no LLM"| EMAIL["renderEmail(report)"]
  ENV -.-> RT
  ENV -.-> RS
```

**Trust boundaries.** (1) Browser ↔ server: the browser is hostile input; route handlers validate bodies
with Zod and cap upload size/MIME. (2) Server ↔ provider: keys live only in the server process, read once
via `env.ts`, never returned in a response, never logged. (3) Provider response ↔ app: **model output is
untrusted data until it passes `structuredReportSchema` plus the grounding checks** — the whole point of
FR-4. (4) Transcript ↔ prompt: the transcript is data confined between `<<<TRANSCRIPT` markers, marker
strings stripped (I-5), no tools/retrieval on the call (I-6), so a successful injection's blast radius is
capped at "a wrong report", which the schema and grounding checks then catch.

**Why the pipeline runs server-side even though NG-1/NG-2 say this is a toy:** it is the cheapest way to
make the prototype an honest rehearsal of build week. `POST /api/transcribe` and `POST /api/structure` map
**1:1 onto two Supabase Edge Functions** in §5. If the prototype called providers from the browser, the
playbook would describe an architecture nobody had ever run.

### 4.2 Interfaces (the load-bearing contracts)

```ts
// src/lib/providers/types.ts
export type Result<T> = { ok: true; value: T } | { ok: false; error: PipelineError };

export interface Transcriber {
  transcribe(input:
    | { kind: "fixture"; fixtureId: string }
    | { kind: "audio"; bytes: Uint8Array; mimeType: string; filename: string }
    | { kind: "resume"; jobId: string }            // §4.7 — never resubmit a running job
  ): Promise<Result<{ transcript: string; jobId?: string; provider: "mock" | "speechmatics"; ms: number }>>;
}

export interface Structurer {
  structure(input: { transcript: string; fixtureId?: string }
  ): Promise<Result<{ report: StructuredReport; calls: 1 | 2; warnings: Warning[]; ms: number }>>;
}
```

Expected failures are values (`Result`), not exceptions — the UI must render two *distinct* error states
(UX-SPEC §5.3) plus a third warning state (§5.3b), and a thrown error collapses that distinction. Only
programmer errors throw. `getTranscriber()` / `getStructurer()` in `factory.ts` are the **only** place that
reads mode, satisfying SC-5 by code review: one file, two switches.

### 4.3 File layout (feature-organized, every file < 400 lines)

```
prototype/
  package.json  tsconfig.json  next.config.ts  eslint.config.mjs
  vitest.config.ts  playwright.config.ts  .env.example  README.md
  fixtures/hvac-00{1,2,3,4}-*.json          # AI-QUALITY §3 verbatim — ONLY valid fixtures live here
  fixtures/audio/README.md                   # what to record on Aug 3 (ASSUMPTIONS A-13)
  evals/{grade.ts,run.ts,mutants.ts,latency.ts}
  evals/baselines/keywordExtractor.ts        # §7 SC-B1
  evals/results/.gitkeep
  src/app/{layout.tsx,page.tsx,globals.css}
  src/app/jobs/new/page.tsx      src/app/jobs/[id]/page.tsx
  src/app/api/transcribe/route.ts  src/app/api/structure/route.ts  src/app/api/health/route.ts
  src/features/capture/{CaptureScreen.tsx,UploadDropzone.tsx,RecordButton.tsx,
                        PipelineStepper.tsx,useCapturePipeline.ts,capture.css}
  src/features/dashboard/{DashboardScreen.tsx,JobRow.tsx,DashboardEmpty.tsx,dashboard.css}
  src/features/report/{ReportView.tsx,FindingCard.tsx,SeverityBadge.tsx,CategoryChip.tsx,
                       EvidenceQuote.tsx,ActionItemRow.tsx,MaterialsTable.tsx,
                       UnclearPanel.tsx,TranscriptPanel.tsx,report.css}
  src/features/email/{EmailDraftPanel.tsx,email.css}
  src/features/jobs/{types.ts,jobStore.ts,useJobs.ts,openActions.ts,demoSeed.ts}
  src/lib/report/{schema.ts,prompts.ts,guardrails.ts,grounding.ts,dueWindow.ts,emailTemplate.ts}
  src/lib/report/__fixtures__/malformed/*.json   # 8 deliberately-invalid payloads — NOT under fixtures/
  src/lib/providers/{types.ts,factory.ts,mockTranscriber.ts,speechmaticsTranscriber.ts,
                     mockStructurer.ts,featherlessStructurer.ts,httpClient.ts}
  src/lib/{config/env.ts,fixtures/index.ts,log.ts}
  src/components/ui/{Button.tsx,StatusChip.tsx,Toast.tsx}
  src/styles/tokens.css                      # UX-SPEC §4 custom properties, verbatim
  e2e/demo.spec.ts
```

The malformed payloads live under `src/lib/report/__fixtures__/malformed/`, **deliberately outside
`fixtures/`**: `fixtures.test.ts` asserts that *every* file under `fixtures/` is PII-free, schema-valid and
evidence-grounded, so storing a corrupted payload there would fail the hygiene test on purpose and make
both tests meaningless. (`AI-QUALITY.md` §4.4 now records the same constraint.) Unit tests are colocated;
only the Playwright spec lives apart.

### 4.4 Pipeline control flow, guardrail order, retry budget, timeouts

The client orchestrates two sequential `fetch` calls and drives the four-step stepper locally
(`upload → transcribing → structuring → ready`). No SSE: two request lifecycles map exactly onto the four
steps, and streaming would be complexity for a local demo.

**Guardrail execution order.** `AI-QUALITY.md` §4.2 lists guardrails by id, not by execution order (it
now carries a pointer to this section as the authority). Run them in this order, because a truncated
response is a *budget* failure, not a schema failure, and diagnosing it as the latter spends the single
repair on a prompt that cannot fix it:

1. **O-11** `finish_reason === "length"` → truncated. Retry immediately with `max_tokens: 1800`. Do not
   attempt to parse a JSON fragment.
2. **O-1** extract JSON (strip fences, take the first balanced `{…}`). Never regex-repair contents.
3. **O-2** `JSON.parse`.
4. **O-3** Zod `structuredReportSchema`.
5. **O-4** null scan → **O-5** placeholder scan.
6. Post-validation, non-blocking: **O-9** `dueWindow` auto-correct + warn, **O-10** PII scan + redact +
   log, **O-7/O-8** grounding warnings.

**Retry budget: exactly 2 model calls per structuring request, hard-capped.** One initial call plus at most
one repair. The O-11 truncation retry *is* that repair (with `max_tokens` raised) — it is not an extra
call, and a truncation followed by a schema failure does **not** buy a third attempt. A second failure
returns `Err(StructuringError)` carrying the validator message and the raw model text; the UI shows
UX-SPEC §5.3's malformed-output panel with **[Retry structuring]** (a fresh request, itself capped at 2
calls, re-running structuring only — never re-upload, never re-transcription) and **[View raw output ▾]**.
The cap is enforced by a counter inside `featherlessStructurer.ts` and asserted in M5's request-shape
tests. Separately, `httpClient.ts` enforces the per-session cap `MAX_LLM_CALLS_PER_SESSION=25` (I-7),
which is ≥12 complete structuring requests.

**Timeout budget.** A 45 s client abort (the Round-1 figure) would have killed the server-side retry it
was meant to permit, and would have surfaced it as a transcription-style timeout. Decision: **keep the
retry server-side and raise the client abort** — the repair prompt and the API key must both stay off the
browser.

| Boundary | Limit | Reconciliation |
|---|---|---|
| Single model call (server) | **35 s** abort | Tighter than AI-QUALITY §5.3's original 45 s per-attempt figure, deliberately |
| Both calls, worst case | **70 s** of model time | 35 × 2 = 70 s, which **fits inside the 75 s retry-path hard limit** §5.3 originally specified — 45 × 2 = 90 s would have blown straight through it. This is the whole reason the per-call limit was tightened rather than the retry moved client-side |
| Whole `/api/structure` request (server) | **80 s** budget, then `Err` | 70 s of model time + repair-prompt assembly + validation work |
| Client abort on `/api/structure` | **90 s** | Server budget + network overhead. A client abort is a *visible* error, never a silent hang |
| Client abort on `/api/transcribe` | **120 s** (batch polling) | Aborting the client does **not** cancel the Speechmatics job — see §4.7 |

**These 80 s / 90 s figures supersede AI-QUALITY §5.3's original client-timeout line, and §5.3 has been
updated to match** (Round 3) — it now restates this table rather than carrying a stale 45 s number that a
builder might implement against.

**Escalation rule — a slow model is a model problem, not a timeout problem.** If the Day-1 baseline shows
**p50 or observed max for a single call exceeding 30 s**, switch to `Qwen/Qwen3-32B` (cheaper *and*
faster) **before** touching any timeout. Raising limits to accommodate a slow model hides the problem,
pushes the worst case past the 80 s budget, and makes the demo feel broken in front of judges. Recorded in
RK-9 and in AI-QUALITY §5.3 so it cannot be quietly forgotten under time pressure.

### 4.5 Persistence — in-memory store + localStorage mirror, seeded only on demand

Chosen over a JSON file on disk. Rationale: (a) NG-2 forbids real persistence, and a file write needs a
server route + `fs`, more code for less value; (b) a file accumulates state across demo runs, rotting the
"one command, zero config, deterministic" promise (SC-1, NFR-7); (c) native.builder output is client-only
Vite+React, so a client-owned store is what actually transplants (UX-SPEC §9); (d) a server-side in-memory
Map is lost on every Next dev hot reload, which looks like a bug mid-demo.

**The store starts genuinely empty and is never auto-seeded** — auto-seeding made the dashboard empty
state unreachable while M3 claimed to demonstrate it. Demo jobs load only via the explicit **"Load demo
jobs"** control in the empty state; **"Reset demo data"** clears back to true zero. Both are specified in
UX-SPEC §5.1/§8. The seeded state is exactly the four fixtures: **4 jobs, 8 findings, 11 open action
items, 4 materials, 5 `unclear` entries** — and every count in every UX-SPEC wireframe matches that, so
the screens a Builder agent is asked to reproduce are screens its own seed data can actually produce.
Trade-off accepted: the store is client-only, so dashboard and detail are client components hydrating from
localStorage in an effect. Cost: a one-frame skeleton on first paint. Fine for NG-4.

### 4.6 Env contract

`DEPLOYMENT-CONTEXT` §1.2 previously specified a single `MOCK_MODE`; FR-9 specifies per-provider vars.
Both are supported with documented precedence: **per-provider var wins; `MOCK_MODE` is the default for any
provider that doesn't set one; absent everything, mock.** `env.ts` parses with Zod at first import and
fails fast ("FEATHERLESS_MODE=live requires FEATHERLESS_API_KEY"). DEPLOYMENT-CONTEXT §1.2 has been
rewritten to match this exactly.

```bash
MOCK_MODE=true                       # global default
SPEECHMATICS_MODE=                   # mock | live  (overrides MOCK_MODE)
SPEECHMATICS_API_KEY=
SPEECHMATICS_API_URL=https://asr.api.speechmatics.com/v2
FEATHERLESS_MODE=                    # mock | live  (overrides MOCK_MODE)
FEATHERLESS_API_KEY=
FEATHERLESS_API_URL=https://api.featherless.ai/v1
FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct   # P1; NOT the 8B
MAX_LLM_CALLS_PER_SESSION=25         # I-7, enforced in httpClient.ts; a request costs ≤2
NEXT_PUBLIC_APP_NAME=Voice-to-Ops
```

No `NEXT_PUBLIC_*` variable ever holds a key — enforced by a lint rule *and* a unit test on `env.ts`.
There is deliberately no `EMAIL_POLISH` (§1.1).

### 4.7 Speechmatics job lifecycle — resume, don't resubmit

Batch transcription is an async job (P4), so an aborted client request leaves a job **still running and
still billable** on Speechmatics' side. Design:

1. `/api/transcribe` returns the `jobId` as soon as submission succeeds — before polling completes — and
   the capture screen holds it in state.
2. Polling uses capped exponential backoff (1 → 2 → 4 → 8 s, max 8 s, ceiling 110 s).
3. On timeout/abort/error, the transcription-error **[Retry]** sends `{ kind: "resume", jobId }`, which
   re-polls the existing job. It never resubmits the audio. A resubmit would double-bill a $50 credit for
   a job that has probably already finished.
4. If the user chooses **[Choose different file]** instead, the abandoned job is explicitly cancelled via
   `DELETE /v2/jobs/{id}` — **endpoint existence confirmed at V2, not assumed**. If it does not exist, the
   job is left to complete and the `jobId` is logged (`speechmatics.job.abandoned`) so the transcript can
   be retrieved rather than re-paid for.
5. Mock mode implements the same three-branch interface, so the resume path is exercised by tests without
   a key.

---

## 5. Featured decision — how build week handles secrets

The problem (DEPLOYMENT-CONTEXT §2.3/§2.5): native.builder emits **client-side Vite+React**, "backend-only
services are outside the current scope", and the docs pages for environment variables / secrets / api all
404. The only confirmed non-LLM integration is **Supabase**. Meanwhile P6 says Featherless has no
browser-auth story, and P5 says Speechmatics does — for realtime.

### 5.1 Primary — Supabase Edge Function proxy

```mermaid
flowchart LR
  B["native.builder app<br/>Vite+React in browser<br/>holds sb_publishable_ only"]
  EF1["Edge Function: transcribe"]
  EF2["Edge Function: structure"]
  SEC[("Supabase secrets<br/>SPEECHMATICS_API_KEY<br/>FEATHERLESS_API_KEY")]
  SM["Speechmatics /v2/jobs"]
  FT["Featherless /v1/chat/completions"]
  B -->|"audio blob"| EF1 --> SM
  B -->|"transcript"| EF2 --> FT
  SEC -.-> EF1
  SEC -.-> EF2
  EF1 -->|"CORS: Allow-Origin = published app origin"| B
  EF2 --> B
```

Why primary: Supabase is the *one* integration native.builder is confirmed to support (§2.6), its Edge
Functions are server-side Deno with a first-class secret store (P9), and they control their own CORS
headers — solving key exposure **and** CORS in one move. The two functions are line-for-line the same
logic as the prototype's two route handlers (§4.1), so build week is a port of proven code rather than a
design exercise. The browser holds `sb_publishable_…` only; `sb_secret_…` and both provider keys stay in
the function environment.

### 5.2 Fallback ladder — only if the primary fails

1. **Speechmatics via temporary JWT (P5)** — a 60 s token minted from the API key; the long-lived key is
   never shipped. It still needs somewhere to mint, so it only helps if *some* server-side sliver exists.
   Batch acceptance is verified at V2.
2. **Featherless direct from the browser** — the key would sit in the shipped bundle. Accept **only** as a
   demo-day last resort, and only with **all** of the following (security audit finding H-3 — none of
   these is optional):
   - **Verify no payment method is attached to the Featherless account, and set a hard spend cap plus a
     usage alert, before generating the key.** "Funded solely by the $25 promo credit" is a real ceiling
     **only** if there is no card on file — with one attached, a harvested key has no ceiling at all.
   - Inference-only scope (A-7).
   - **Forbidden in combination with GitHub repo-sync.** If V5 branch (c) fires and organizers approve
     hosting the generated code elsewhere via the confirmed GitHub repo-sync integration, this rung must
     not be in use for that project — and if it already was, rotate the key **before** any sync runs. A
     browser-exposed key committed into a synced git repository is a permanent leak that later rotation
     cannot undo.
   - **Rotation, resolved:** rotate the exposed key **immediately once its verification/testing window
     ends, before the demo video is recorded** — not "after judging." This bounds the exposure window to
     the minimum needed to confirm the leg works; the demo video and judged public URL then run against
     rung 3 (pre-computed pipeline) for the Featherless leg. Separately, rotate **every** key issued for
     the hackathon — exposed or not — again after judging concludes, as final hygiene. Stated identically
     in `hackathon/INTEGRATIONS.md` §2 and `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §6.3/§9.
   - An explicit line in `INTEGRATIONS.md` and the demo notes stating the key was exposed, for how long,
     and why. Never presented as the production design.
3. **Pre-computed pipeline** — if both fail, the demo runs against pre-computed transcripts and reports
   (the fixtures), with live mode shown as a single scripted call. Honest, and it still demonstrates the
   workflow. This is the floor: **the demo cannot fail because of the secrets question.**

### 5.3 Day-1 verification (Aug 3, in order, timeboxed 90 min)

**Pre-condition, decided before Aug 3 rather than during it:** the native.builder plan tier. The Free plan
is 50 one-time credits, **one project**, and **no version revert** (P10) — so there is no free scratch
project, every verification prompt spends the same credits as the build, and a bad generation on Aug 8
cannot be undone. Recorded as `ASSUMPTIONS.md` A-14, which also carries the overrun trigger. Two workable
paths:

| Path | Credit budget | Consequence |
|---|---|---|
| **Stay Free** (50 credits, 1 project, no revert) | **8** for V1–V4, **35** for build, **7** slack | V1–V4 run **inside the real entry project**, not a scratch one. That is fine for eligibility — it is in-window work in the entry project, so it *counts as* building with native.builder rather than competing with it. Regenerations are expensive and irreversible: batch prompts, front-load the cheap Product Architect pass |
| **$20 Builder plan** | 100 credits/mo, multiple projects, **version revert**, no branding | Removes the scratch-project problem, the no-revert problem, and the branding on the judged URL. A $20 in-window spend, which C-4 permits only with explicit user approval — hence deciding it in advance |

**Overrun trigger (A-14):** the moment verification passes **8 credits**, stop and pick one — execute the
A-14 upgrade, or stop verifying and fall to §5.2 rung 3. Do not fund "one more verification prompt" out of
the build budget.

| # | Question | Test | If NO |
|---|---|---|---|
| V1 | Can a native.builder app call a Supabase Edge Function? | In the entry project: one function returning `{ok:true}`, called from the app | **Proceed to V2 and V3, which become blocking rather than informational** — the whole §5.2 ladder depends on their answers. Do not skip ahead to V4 |
| V2 | Does Speechmatics batch accept a temporary JWT? Does a job cancel/delete endpoint exist? | Mint a JWT, `POST /v2/jobs` with it; then attempt `DELETE /v2/jobs/{id}` | JWT no → long-lived key inside the Edge Function only. Delete no → §4.7 step 4 logs and abandons instead of cancelling |
| V3 | Do Speechmatics and Featherless allow browser-origin requests? | `fetch` from the published preview origin; inspect the preflight | Proxy is mandatory, not optional → if V1 also failed, go straight to §5.2 rung 3 and plan the demo around pre-computed data |
| V4 | Can the Builder agent generate a working `MediaRecorder`? | Prompt for it; test on the published URL | Upload-only — UX-SPEC already makes recording progressive enhancement, so nothing else changes |
| V5 | Can the account publish a **publicly reachable** URL? | Publish; open in an incognito window (A-8) | Three named branches below — this one does not get an escalation verb |
| V6 | How are the promo codes delivered/redeemed? | lablab event page + Discord | Stay in mock mode; the fixtures carry the demo |

**V5 branches.** It is submission-blocking under C-5, so it gets real branches. The only decision-maker is
the user (A-2, solo); the only external authority is the organizers.

- **(a) Blocked by plan tier** → execute the A-14 pre-authorized $20 Builder upgrade immediately. Because
  the decision was taken before Aug 3, this costs minutes rather than a day of deliberation.
- **(b) Technically broken** (publish errors, URL 500s) → native.builder Discord + retry, **timeboxed
  2 h**, then branch (c).
- **(c) Publishing unavailable entirely** → **ask the organizers; do not decide unilaterally.** C-1
  requires the entry be *built primarily with* native.builder; the rules require a public URL but do not
  state that native.builder must *host* it. That gap is an eligibility interpretation, and getting it
  wrong disqualifies the entry — so post the question in the lablab event channel / Discord on Day 1, in
  writing, and keep the answer. If organizers confirm it is acceptable, the confirmed **GitHub repo-sync
  integration** (DEPLOYMENT-CONTEXT §2.3) exports the native.builder-generated code to any static host. If
  they say no, or do not answer within 4 h, keep working branches (a)/(b) — a hosted-elsewhere entry that
  gets disqualified is worse than a late one.

Every V has a fallback, so no single NO stops the build. `INTEGRATIONS.md` (M6) opens with this table, the
credit budget and the overrun trigger; answers filled in on Day 1.

---

## 6. Tech choices — each with the rejected alternative

| Choice | Why | Rejected alternative & trade-off |
|---|---|---|
| **Next.js 16.2.11 (App Router) + TS strict** | Mandated by NFR-1; Route Handlers give a real server boundary for keys with zero extra infra; pinned to Active LTS after the July 2026 security release (P8) | *Vite + React* (matches native.builder exactly) — rejected: no server boundary, so the prototype could not rehearse the proxy topology, which is the highest-value thing it validates. UX-SPEC §9 already forbids Next-only primitives, so portability is preserved anyway |
| **TypeScript over the repo-default Python + LangGraph** | Output must transplant into native.builder's Vite+React; UX-SPEC and AI-QUALITY are already written as TS | *Python + LangGraph* — rejected: LangGraph earns its keep on multi-step agentic control flow with branching state. This pipeline is **two sequential calls, one of which is hard-capped at two model calls** — a graph framework is ceremony here, and it cannot cross into a client-only Vite app |
| **Featherless (open models) over the repo-default Anthropic API** | Partner credit ($25) and the open-model story judges score under Application of Technology; AI-QUALITY §0 already priced and probed it | *Anthropic API* — genuinely better at constrained JSON and would need less guardrail work. Rejected: no partner credit, weaker fit with the event framing, NG-7 forbids spend. **Documented trade-off: we pay for the open-model story in JSON-reliability risk, which is exactly what Gate A measures** |
| **`meta-llama/Llama-3.3-70B-Instruct`** | P1: 32k ctx, $0.65/$0.75, strong instruction-following at ~$0.0015/report | *Qwen3-32B* (cheaper, faster, native tool-calling) — pre-agreed fallback, one env var, decided by Gate A **and by the §4.4 30 s escalation rule** on Day 1. *8B* — rejected outright; will not hold this schema |
| **Schema-in-prompt, not `response_format`** | P2: undocumented on Featherless; a demo four days out cannot depend on an unverified feature. Also portable to native.builder, where we may not control the request body | *JSON-schema constrained decoding* — strictly better *if* supported. Scheduled Day-1 A/B (AI-QUALITY §2.4); adopted only if it strictly dominates |
| **Zod 4 `z.strictObject()`** | Runtime validation at the boundary (FR-4); strict mode surfaces model drift instead of absorbing it; P7 says `.strict()` is the legacy path | *Ajv + JSON Schema* — more portable across languages, but no type inference and a worse error surface for the repair message. *`.strict()` chain* — works, but warns |
| **`Result<T>` unions over thrown errors** | Three distinct UI outcomes (transcription error / malformed output / validated-with-warnings) must survive the call boundary | *try/catch* — collapses them into one catch block, which is exactly the distinction FR-4 cares about |
| **Server-side retry, client abort raised to 90 s** | Keeps the repair prompt and the key off the browser; the §4.4 budget keeps two calls inside the 75 s retry-path limit AI-QUALITY §5.3 set | *Split the retry into a second client call* — would have let the client abort stay at 45 s, but leaks the repair prompt into the browser and doubles round trips. Rejected on trust-boundary grounds |
| **In-memory + localStorage, seeded on demand** | §4.5 | *JSON file*, *SQLite*, *Supabase* — all violate NG-2 and break demo repeatability. *Auto-seeding* — makes the empty state unreachable |
| **No webfonts in the prototype** | Keeps "zero network calls" (NFR-2) literally true; NG-4 exempts the throwaway from the typography bar | *Self-hosted `.woff2` subsets* — an hour of M1 work producing artifacts nobody carries into build week. **Trade-off accepted and written into UX-SPEC §4.2: demo-video screenshots must come from the native.builder entry, not the prototype** |
| **Vitest + Playwright (one smoke)** | Vitest is native to the Vite/TS toolchain and fast; one spec proves the demo path without a visual-regression suite (NG-4) | *Jest* — slower, more ESM friction with Next 16. *Full Playwright suite* — out of scope for a throwaway |
| **Plain CSS custom properties + CSS Modules** | UX-SPEC §4 tokens paste in verbatim and paste *out* verbatim into a Builder-agent prompt | *Tailwind* — the token block is the artifact we hand native.builder; a utility layer would have to be translated, and house rules warn against default-template look |
| **No Anthropic/LangGraph/Snowflake/dbt/Tableau anywhere** | No warehouse, no BI surface, no multi-agent orchestration in this product | Named for completeness: the repo defaults don't fit a single-LLM-call client-side field-ops tool. Deviations justified per row above |

---

## 7. Baselines (for every comparative success criterion)

Any claim of the form "X is better" must name its baseline, and the baseline must be a real attempt with
tuning off. **Two** comparative criteria exist — a third (an email-polish comparison) was deleted along
with the unbuilt feature it measured. Each gets a frozen row in `evals/results/` before any tuning
happens.

| Criterion | Baseline (the thing we must beat) | How it is measured | Fairness rule |
|---|---|---|---|
| **SC-B1 — "the LLM structurer beats a rules-based extractor"** | `evals/baselines/keywordExtractor.ts`: a genuine deterministic extractor — HVAC keyword lexicon (≈60 terms) → finding descriptions, severity by keyword tier, materials by noun+number regex, summary = first two sentences. A good-faith implementation, **tuned against all four fixtures** — the same information the LLM prompt's worked example had | The **same** `evals/grade.ts` grader, same fixtures, same field-level scoring; both scores written side by side into the results file | The extractor had been tuned on 2 of 4 fixtures while the LLM prompt was written against all 4 — an unfair split presented as fairness. Both now see all four. **And the caveat travels with the number: n=4 supports no general claim.** This is an existence proof about *these four cases* — specifically whether a rule engine survives fixture 003's negation and hypothetical traps ("burnout" and "contactor" are exactly what keyword matching gets wrong). If the extractor does *not* fail 003/004, the AI-fit argument in AI-QUALITY §6 is wrong and this plan changes. AI-QUALITY §6 now states that conditional in its own text |
| **SC-B2 — "a prompt/model change improved quality"** | Day-1 frozen row: `meta-llama/Llama-3.3-70B-Instruct`, AI-QUALITY §2.2 prompt **as written**, `temperature 0`, `seed 7`, **retry disabled, O-9 auto-correction disabled, grounding warnings recorded but not corrected**, 3 runs × 4 fixtures | Same grader; Gate A pass/fail plus the Gate B field means; written to `evals/results/<iso>-<model>-baseline.json` | "Tuning disabled" is explicit: no retry, no auto-correct, no post-processing. Later configs are compared to that file, not to memory. A change that only wins *with* retry enabled is reported as "wins with retry", never as "wins" |

**Latency is measured, not eyeballed.** `evals/latency.ts` computes statistics from `evals/results/*.json`,
never from the dev-panel timer on screen. Reporting rules: **p50 requires n ≥ 12** (4 fixtures × 3 runs,
the standard suite); **p95 is not reported below n ≥ 40**, because with 12 samples the 95th percentile is
the maximum wearing a hat and quoting it would be false precision. Until a 40-sample run exists, report
**p50 and observed maximum** against AI-QUALITY §5.3's targets and flag the p95 line as unverified. If
that p50 or observed max exceeds 30 s for a single call, the §4.4 escalation rule fires — switch model,
don't stretch timeouts.

Non-comparative criteria (REQUIREMENTS SC-1..SC-11) are absolute and need no baseline. Gate A/B thresholds
(AI-QUALITY §5.2) are absolute floors, independent of these baselines.

---

## 8. Build plan — milestones in dependency order

Thinnest runnable slice first: M1 gets a green pipeline on an empty app; M2 is the *entire* product loop in
mock mode with unstyled markup. Everything after M2 enriches something that already runs. Estimates assume
solo, part-time, pre-window.

**M0 — Preflight probes (30 min, blocks everything).**
Run and record in `ASSUMPTIONS.md`: `node -v` (expect ≥20.9 for Next 16), `npm -v`, `npm ping`,
`npx --yes next@16.2.11 --version`, `df -h .`, and — because the repo path contains a space — an
`echo "$PWD"` smoke script proving `npm run` scripts execute correctly from a quoted path.
**Accept:** all six commands recorded with actual output; any failure resolved before M1 starts.

**M1 — Scaffold + green gate (2 h).**
`create-next-app` (TS, App Router, no Tailwind) into `prototype/`; pin `next@^16.2.11`, `zod@^4`; scripts
`lint`, **`typecheck` (`tsc --noEmit`)**, `test`, `test:e2e`, `build`, `demo`, `eval`, `scan:secrets`;
`vitest.config.ts` with v8 coverage thresholds at 80% over **`src/lib/**`, `src/features/jobs/**`,
`src/features/report/**`** (matching NFR-5's named modules — a `src/lib/**`-only glob would exclude the
report-rendering logic NFR-5 explicitly requires); ESLint flat config incl. `react/no-danger` and a rule
banning key-like `NEXT_PUBLIC_*`; `.env.example` per §4.6; `.gitignore` covering `.env*` except
`.env.example`; `src/styles/tokens.css` from UX-SPEC §4 verbatim (three severity triples, no webfonts);
one trivial passing test.
**Accept:** `npm run lint && npm run typecheck && npm run test && npm run build` exits 0 with zero
warnings (SC-2, NFR-4); `git status` clean of `.env.local`; `npm run scan:secrets` returns clean;
**repo contains no Dockerfile, CI config, `vercel.json` or `netlify.toml` (SC-11, first half)**.

**M2 — Mock pipeline end-to-end (4 h) — the thinnest runnable slice.**
Fixtures lifted verbatim from AI-QUALITY §3; `schema.ts` (Zod 4 port per P7); `prompts.ts`;
`guardrails.ts` — **input checks I-1..I-6 and output checks O-1..O-11 in the §4.4 execution order,
including I-5 (marker stripping), O-9 (dueWindow auto-correct) and O-10 (PII redact)**. Note the
boundary: **I-7 (the per-session call cap) is NOT in `guardrails.ts`** — it is a transport-layer counter
owned solely by `httpClient.ts` in M5, and duplicating it in two places would give two counters that
disagree. `grounding.ts`; `dueWindow.ts`; `factory.ts` + both mock adapters; both route handlers; a
deliberately ugly capture page → report render.
**Accept:** `npm run demo` starts the app; each of the 4 fixtures produces a rendered report; mock output
is byte-identical to `gold` for all four (Gate A8); zero network requests in the Network tab; a malformed
payload from `src/lib/report/__fixtures__/malformed/` produces the error panel, never a partial render;
**plus two named unit tests — (i) a report containing `"call Mr Alvarez on 555-0134"` renders
`[redacted]` and emits a `pii.redacted` log event (O-10, which Gate A7 depends on), and (ii) a `major`
finding whose action item claims `dueWindow: "immediate"` with no stated timeframe is corrected to
`within_7d` and emits a `duewindow.corrected` warning (O-9)**.

**M3 — Screens, states, and styling (5 h). Depends on M2.**
All four UX-SPEC surfaces; PipelineStepper with its four × four states and `aria-live` region; both error
copies plus the §5.3b warning state; dashboard with open-action counts **and the zero-findings row
treatment** (UX-SPEC §7 JobRow — `hvac-004` seeds a Ready row with no findings, so this is on screen from
first paint, not an edge case); **UnclearPanel, CategoryChip and EvidenceQuote**; email slide-over with
copy-to-clipboard; job store with **Load demo jobs / Reset demo data**.
**Accept:** every state in UX-SPEC §5 reachable in the running app — **including the dashboard empty
state**, which is the genuine first-run state; **the seeded dashboard reads exactly `4 jobs · 11 open
actions` with per-row counts 6 / 1 / 3 / 1**, matching UX-SPEC §3 Screen 1 and the fixtures; **fixture
`hvac-004` renders its three `unclear` entries under "Not determined on this visit" and its row shows
"– No findings", not a blank cell and not a fourth severity badge**; every finding shows a category chip
and an evidence quote; keyboard-only completion of capture → save → email → copy; no file over 400 lines.

**M4 — Eval harness (3 h). Depends on M2 (not M3).**
`evals/grade.ts` (AI-QUALITY §5.1 matching + scoring), `evals/run.ts` (gates, JSON output),
`evals/latency.ts` (§7 reporting rules), `evals/baselines/keywordExtractor.ts` tuned on all four fixtures,
`fixtures.test.ts` (§4.4 hygiene), `grader.test.ts`.
**Accept — read this carefully:** in mock mode `produced === gold`, so Gate A passing is *trivial* and
proves nothing about the model. The real bar is: (a) `evals/mutants.ts` generates 8 perturbed reports —
dropped critical finding, severity downgrade, invented "compressor burnout" finding, ungrounded evidence
quote, `null` in an optional field, extra key, unresolvable `relatedFindingIds`, padded `unclear[]` — and
the grader **fails the correct named gate for each** (A3/A4/A5/A6); (b) the keyword baseline runs and
scores on all four fixtures; (c) `npm run eval` writes a results file and `evals/latency.ts` refuses to
print a p95 below n = 40. Gate A against a real model is an **Aug 3** activity, not a prep-phase claim.

**M5 — Live adapters, code-complete/untested (3 h). Depends on M2.**
`speechmaticsTranscriber.ts` (submit → poll with capped backoff → fetch, **plus the `resume` branch and
the optional cancel from §4.7**), `featherlessStructurer.ts` (`temperature 0`, `seed 7`,
`max_tokens 1200`, O-11 retry at 1800), `httpClient.ts` (per-call 35 s abort, one retry on 5xx/429
honouring `Retry-After`, redacted logging, **and the single I-7 session counter**).
**Accept:** live paths exercised only against a local mock HTTP server (`msw` or a Vitest fetch stub)
asserting exact request shape — URL, headers, body, poll loop, backoff; **an explicit test that a
structuring request issues at most 2 model calls and that a third is refused (§4.4)**; **an explicit test
that `{ kind: "resume", jobId }` issues `GET /v2/jobs/{id}` and never `POST /v2/jobs` (§4.7)**; **a test
that the I-7 counter blocks at 25 and that no second counter exists in `guardrails.ts`**;
`FEATHERLESS_MODE=live` without a key fails fast with a readable message; SC-5 verified by inspection.
**Explicitly untested against the real APIs** — that is the Aug 3 job, and this plan says so rather than
implying coverage it does not have.

**M6 — `hackathon/` package (4 h). Parallel to M3–M5; needs only M2's decisions.**
Six docs per FR-11..FR-16. `INTEGRATIONS.md` opens with the §5.3 V1–V6 table, the plan-tier/credit-budget
pre-condition and its overrun trigger, and §5's secrets ladder. `NATIVE-BUILDER-PLAYBOOK.md` carries the
FR-1..FR-7 → build-step mapping (SC-6) and quotes UX-SPEC §3 wireframes and §4 tokens as literal prompt
input — **safe to paste only because ADR-0's knock-on edits are applied and the wireframe counts are
fixture-accurate**. `TIMELINE.md` front-loads V1–V6 into Aug 3 morning, adds the audio-recording session
(A-13) to Aug 3 afternoon, reserves Aug 9 as buffer and Aug 10 for recording + submission.
`prototype/fixtures/audio/README.md` specifies the four clips to record.
**Accept:** SC-6, SC-7, SC-9, SC-10 verified by reading; every FR-1..FR-7 row has a non-empty build step;
`SUBMISSION-CHECKLIST.md` has one checkbox per C-5 artifact plus the eligibility line; **`ASSUMPTIONS.md`
A-12 attestation reads true against the finished repo (SC-11, second half)**.

**Cut order if time runs short (cut scope, not quality):** RecordButton → keyword baseline (SC-B1) →
dashboard styling polish → the §5.3b warning-state visuals. Never cut: the 4 fixtures, the guardrails, the
two error states, the UnclearPanel, M6.

---

## 9. Testing and verification

CI gate (`.github/workflows/ci.yml` — inert until the repo gets a remote, per NG-3 nothing deploys):
**`npm run lint && npm run typecheck && npm run test && npm run build && npm run test:e2e && npm run scan:secrets`**
— `typecheck` is explicit because SC-2 and NFR-4 name it and `next build` does not reliably fail on type
errors in every config. `npm run eval` runs manually before any commit that touches the eval surface.

| Layer | Tool | What it covers | Bar |
|---|---|---|---|
| Unit | Vitest | `schema.ts`; `guardrails.ts` (**8 malformed-output cases from `src/lib/report/__fixtures__/malformed/` — missing key, bad enum, `null`, extra key, unresolvable id, prose-wrapped, fenced, truncated** — satisfies SC-3; plus the O-9 and O-10 cases named in M2); `grounding.ts`; `dueWindow.ts`; `emailTemplate.ts` snapshot per fixture; `env.ts` precedence + fail-fast; `jobStore`/`openActions` incl. the empty → seed → reset cycle and the 11-open-action seed total | ≥80% over `src/lib/**`, `src/features/jobs/**`, `src/features/report/**` (NFR-5), enforced as thresholds so it fails the build rather than producing a report nobody reads |
| Adapter | Vitest + fetch stub | Mock adapters return `gold` byte-identically; live adapters produce the exact HTTP shape from P1/P4; the ≤2-call cap; the I-7 session cap; the resume-don't-resubmit branch | Every live adapter has a request-shape test |
| Fixture hygiene | Vitest | AI-QUALITY §4.4 over `fixtures/` only: no PII patterns; **every `gold.evidence` passes `isEvidenceGrounded` against its own transcript**; gold parses against the schema; length bounds; id sequences resolve | Cheapest test in the suite; catches "someone edited a transcript and silently invalidated a gold quote". Malformed payloads live elsewhere (§4.3) precisely so this test stays meaningful |
| Grader | Vitest | 8 mutants → the correct named gate fails for each (§8 M4) | A grader that never fails anything is worse than no grader |
| E2E smoke | Playwright, 1 spec | Mock-mode demo path: **empty dashboard** → Load demo jobs → **header reads `4 jobs · 11 open actions`** → new job → fixture 001 → stepper reaches Ready → report shows 5 findings / 1 critical / category chips / evidence quotes / "Nothing outstanding." → save → detail → email panel → copy. Plus two negatives: a malformed payload → error panel with raw-output disclosure; fixture 004 → three unclear entries, zero findings, "– No findings" on its dashboard row, no blank screen | Runs headless in `npm run test:e2e`; the demo path can never silently break, and the seeded counts are asserted rather than assumed |
| Latency | `evals/latency.ts` | p50 over n ≥ 12 and observed max, computed from `evals/results/*.json` — never read off the UI timer; p95 suppressed below n = 40; >30 s single call triggers the §4.4 model-switch rule | Numbers that cannot be justified are not printed |
| Manual | Checklist in `prototype/README.md` | Keyboard-only pass; `prefers-reduced-motion`; all UX-SPEC §5 states | Demo-path only (NG-4) |

Not built, deliberately: visual regression, cross-browser matrix, Lighthouse budgets, load testing — all
excluded by NG-4 for a throwaway. If the native.builder entry needs them, they are build-week concerns.

---

## 10. Security

- **Secrets.** No key in the repo, ever (NFR-3). `.gitignore` covers `.env*` except `.env.example`. Keys
  are read once in `env.ts` and used only inside route handlers; `/api/health` returns mode + model name
  and **never** a key or a key prefix. `httpClient.ts` redacts `Authorization` before any log line.
- **`npm run scan:secrets` — what it actually greps.** A repo-local Node script (repo-owned tooling only;
  no remote script execution, per NFR-1 and house hook rules) that scans **tracked files only**
  (`git ls-files`) and exits non-zero on any hit:

  | Pattern | Catches |
  |---|---|
  | `sk-[A-Za-z0-9]{20,}` | OpenAI-style keys, the shape Featherless issues on its OpenAI-compatible surface |
  | `\bfeatherless[_-]?(api[_-]?)?key\b\s*[:=]\s*\S+` (case-insensitive) | a Featherless key assigned to any variable or YAML/JSON field |
  | `\bspeechmatics[_-]?(api[_-]?)?key\b\s*[:=]\s*\S+` (case-insensitive) | the same for Speechmatics |
  | `\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.` | a JWT — catches a pasted Speechmatics temporary key (P5) |
  | `sb_secret_[A-Za-z0-9]+` | a Supabase secret key that must never leave an Edge Function (P9) |
  | `sb_publishable_[A-Za-z0-9]+` | **warn, not fail** — publishable keys are safe in a browser, but one in *this* repo means build-week config leaked into prep |
  | `[A-Za-z0-9_\-]{32,}` in a `.env*`, `.json`, `.ts` or `.md` file, excluding an allowlist | generic high-entropy strings — the catch-all for a key shape we haven't seen |

  The generic rule needs an allowlist (lockfile hashes, `evals/results/*` run ids, the fixture text
  itself) or it drowns in false positives; the allowlist lives beside the script and every entry carries a
  one-line reason. **On Aug 3, add the promo-code pattern** once the codes' actual shape is known
  (V6) — until then it cannot be written, and guessing it would add a rule that matches nothing.
- **Prompt injection.** The transcript is the untrusted payload. Contained between `<<<TRANSCRIPT` markers
  in the *user* message; literal marker strings stripped from input (I-5, owned by `guardrails.ts` in M2
  and unit-tested); system-prompt rule 14 declares the transcript to be data; **no tools, no function
  calling, no retrieval, no URL fetch** on the call (I-6). Blast radius is capped at "produces a wrong
  report", which the schema and grounding checks catch. Documented in `INTEGRATIONS.md` so build week
  doesn't quietly add a tool call.
- **PII.** R10 forbids names/phones/emails/companies in output; O-10 scans, redacts to `[redacted]` before
  render, and logs every hit (M2 test); fixture hygiene asserts no PII in the fixtures themselves. Note
  that ADR-0 removing `owner` deletes the largest PII *generation* surface at the schema level, which is
  strictly better than redacting after the fact.
- **Input validation at every boundary.** Route handler bodies parsed with Zod; upload capped (≤25 MB,
  allowlist `audio/mpeg|wav|mp4|m4a|x-m4a`, extension *and* MIME checked); I-1/I-2/I-4 transcript bounds;
  **transcripts are never silently truncated** — over-length is a visible BLOCK, because a dropped tail is
  a dropped critical finding.
- **Spend guards.** `MAX_LLM_CALLS_PER_SESSION=25` — **I-7, enforced in exactly one place,
  `httpClient.ts` (M5)**, so there is one counter and one source of truth — plus the ≤2-call cap per
  structuring request enforced in `featherlessStructurer.ts`. §4.7's resume-don't-resubmit rule prevents
  an aborted transcription from being billed twice.
- **Rendering.** Model text renders as text nodes only — no `dangerouslySetInnerHTML` anywhere, enforced
  by `react/no-danger`. The email body is plain text.
- **Build week.** §5: the browser holds `sb_publishable_…` only; provider keys live in Edge Function
  secrets. If §5.2 rung 2 is ever used, the key is promo-funded with no payment method on file,
  narrowest-scope (A-6/A-7), never combined with GitHub repo-sync, and rotated immediately once its
  verification/testing window ends and before the demo video is recorded — not after judging (§5.2's
  full rung-2 preconditions, Round 4). Every key issued for the hackathon is rotated again after judging
  concludes, regardless. The exposure, if it occurred, is written down in `INTEGRATIONS.md`.
- Out of scope by NG-1: authn/authz, CSRF, rate limiting beyond the in-process call cap, CSP hardening
  (a basic `next.config.ts` header set is included anyway — it is three lines).

## 11. Observability

Designed in, sized for a prototype: **structured JSON to stdout, plus durable eval artifacts.**
`src/lib/log.ts` emits one line per event: `{ ts, requestId, event, mode, model, ms, ...fields }`. Events:
`pipeline.transcribe.{start,ok,resume,err}`, `pipeline.structure.{start,ok,retry,err}`,
`guardrail.{id}.hit`, `grounding.warn`, `pii.redacted`, `duewindow.corrected`, `budget.remaining`,
`speechmatics.job.{submitted,polled,abandoned}`. Mock adapters log the `[MOCK] …` prefixes
DEPLOYMENT-CONTEXT §1.3 requires, so it is obvious on screen that nothing left the machine. A `requestId`
is generated per pipeline run and echoed to the client, so a UI error traces to its log line. Every eval
run writes `evals/results/<iso>-<model>.json` (per-field scores, gate results, latency samples, token
counts, config) — a model swap becomes a diff, not an argument (AI-QUALITY §5.2) — and it is the *only*
source `evals/latency.ts` reads. The UI's dev-panel step timer is an operator convenience and explicitly
**not** a measurement instrument (§7). No hosted APM, no tracing backend, no metrics store — none of it
survives contact with build week.

---

## 12. Risks and mitigations

| # | Risk | L×I | Mitigation | Trigger → fallback |
|---|---|---|---|---|
| RK-1 | **Open-model JSON reliability.** Llama 3.3 has no native tool-calling on Featherless and `response_format` is undocumented (P2); mid-size models emit `null`, placeholders, fences, extra keys | H×H | Schema-in-prompt with a worked example; strict Zod; the §4.4 ordering (truncation checked first, so the one repair isn't wasted); null/placeholder scans; Gate A2 (≥10/12 first-pass) is the tripwire | Gate A fails Aug 3 → switch `FEATHERLESS_MODEL` to `Qwen/Qwen3-32B` (native tool-calling family, cheaper, faster) — one env var. Still failing → adopt `response_format` if the §2.4 A/B says it works |
| RK-2 | **native.builder capability unknowns** — audio, secrets, CORS, publish scope, and the Free ceiling (1 project / 50 credits / no revert) | H×H | §5.3 V1–V6 timeboxed to Aug 3 morning, each with a written fallback; the plan-tier decision taken **before** the window (A-14) with a mechanical credit overrun trigger; V1 failing routes to V2/V3 instead of skipping them | V4 no → upload-only. V1 no → V2/V3 become blocking, then the §5.2 ladder. V5 no → the three named branches in §5.3 |
| RK-3 | **Promo codes TBA** (C-2, R-1) | M×H | Entire prototype and demo run in mock mode with zero keys; fixtures are demo-grade content, not placeholders | Codes late → build and record the demo in mock mode, splice a live call in when keys land. Never arrive → the demo still runs; `INTEGRATIONS.md` states which legs were live |
| RK-4 | **Solo time budget** (C-3, R-5) — ~21 h of prep milestones plus a week of build, part-time | H×M | Vertical slices: M2 is a complete working product; M3–M6 are enrichment; M6 parallelizes. Explicit cut order in §8 | Behind after M2 → cut in the §8 order. Behind in-window → cut the email draft last-first (A-9) |
| RK-5 | **Fixture-vs-real-audio gap** (R-4) — mock transcripts are clean text; real field audio is noisy, disfluent, accented | M×H | Fixtures are written *as speech* (fillers, self-corrections, restarts), so the structurer already faces disfluency. Recording and transcribing the four clips is scheduled for **Aug 3 afternoon**, and the reasons it cannot happen earlier are in A-13 — this plan, A-13, §13 and AI-QUALITY §3.5 now all say the same thing | STT poor on Aug 3 → demo the upload path with the cleanest clip; the text-fixture path remains the guaranteed demo input |
| RK-6 | **Mock mode gives false confidence.** `produced === gold` makes every gate pass trivially | M×H | Named in M4's acceptance criteria; the grader is validated by 8 mutants, not by fixtures it cannot fail; §7 forbids calling a mock-mode Gate A pass a model result; DEPLOYMENT-CONTEXT §1.3 and AI-QUALITY §4.5 now carry the same warning | Any doc or demo claiming "evals pass" pre-window must say "mock mode, grader validated by mutants" |
| RK-7 | **Credit exhaustion** ($25 Featherless / $50 Speechmatics / 50 native.builder) | M×M | Mock default for all UI iteration; the single I-7 session cap in `httpClient.ts` plus the ≤2-call structuring cap; a full eval suite is ~$0.02 (AI-QUALITY §5.3), so the real exposure is a loop, not normal testing. **On the Speechmatics side the specific leak is an aborted batch job that keeps running and stays billable — §4.7 makes [Retry] resume the existing `jobId` and never resubmit, and cancels via `DELETE /v2/jobs/{id}` where V2 confirms that endpoint exists.** On the native.builder side, A-14's 8/35/7 split has a mechanical overrun trigger | Budget log crosses 50% → live calls restricted to scripted checkpoints. native.builder verification past 8 credits → upgrade or stop verifying (A-14) |
| RK-8 | **Docs drift apart** — the contract is referenced in five files | M×H | ADR-0 names one authority and its table now lists twelve reconciled locations across **all five** companion docs. Round 3 closed the last gap: `AI-QUALITY.md` itself had been excluded from the precedence sweep and still carried an open "update REQUIREMENTS or reject" action, a live-looking `EMAIL_POLISH` spec, and a superseded 45 s timeout. `schema.ts` is the single runtime source; fixtures are tested against it | Any future contract change edits `schema.ts` + every location in the ADR-0 table in one commit, or it doesn't ship. **The sweep includes the doc the contract lives in** — that was the miss |
| RK-9 | **Latency makes the demo feel broken** — 70B p50 ≥12 s, p95 ≤25 s, and a repair can double it | M×M | Determinate 4-step stepper, elapsed counter after 8 s, and a `"(retrying)"` label so the extra wait is explained; 90 s client abort with a retry affordance; §4.4's budget keeps the worst case inside 80 s server-side. **Escalation rule: if the Day-1 baseline shows p50 or observed max for a single call above 30 s, switch to `qwen3-32b` before adjusting any timeout** — stretching limits to fit a slow model hides the problem and pushes the two-call worst case past the budget | Feels slow on Aug 8 → model switch, not prompt surgery and not a bigger timeout |
| RK-10 | **Next 16 / Zod 4 version friction** | L×M | P7/P8 pin exact versions and record the API deltas up front; M1's green gate (including `typecheck`) catches breakage on an empty app, before there is code to debug | Scaffold fails on 16.2.11 → drop to 15.5.21 Maintenance LTS (App Router is stable there); record the deviation in ASSUMPTIONS.md |
| RK-11 | **Eligibility misstep on hosting** — if native.builder cannot publish, the temptation is to self-host and hope | L×H | §5.3 V5 branch (c) makes this a written question to the organizers on Day 1, never a unilateral call; the confirmed GitHub repo-sync integration is the mechanism *if* they approve | No answer within 4 h → keep working branches (a)/(b); a disqualified entry is worse than a late one |

---

## 13. Open questions (owner + deadline)

1. Does Speechmatics batch `/v2/jobs` accept a temporary JWT, and does a job cancel/delete endpoint
   exist? → V2, Aug 3. Both feed §4.7.
2. Does `response_format` work on Featherless for Llama 3.3? → AI-QUALITY §2.4 A/B, Aug 3, ~$0.05.
3. Can native.builder call a Supabase Edge Function? → V1, Aug 3; if no, V2/V3 become blocking.
4. Free tier or the $20 Builder plan? → **user decision, due Aug 2** (pre-window). Recorded as
   `ASSUMPTIONS.md` A-14 with both credit budgets, the no-revert argument, and the overrun trigger, so
   Day 1 executes rather than deliberates.
5. If native.builder cannot publish a public URL, is hosting the generated code elsewhere eligible? →
   **organizers, asked in writing on Aug 3** (V5 branch c). Not ours to decide.
6. What shape are the promo codes? → V6, Aug 3; needed before the `scan:secrets` promo-code pattern
   (§10) can be written, since guessing it would add a rule that matches nothing.

*(The former "should the audio fixtures be recorded before Aug 3?" question is answered and closed: no.
It requires the user's own voice and a key that does not exist, and recording without transcribing
produces untested artifacts. The decision and its reasoning are in `ASSUMPTIONS.md` A-13; RK-5, §2, §8 M6
and AI-QUALITY §3.5 all agree with it.)*

---

## Revision log

- **Round 1 (2026-07-25) — initial draft.** Probed the live environment (P1–P10) and let the findings
  drive the design — most consequentially P5/P6, whose asymmetry (Speechmatics has a sanctioned
  browser-auth path, Featherless does not) produced the §5 secrets ladder. Recorded ADR-0 adopting the
  AI-QUALITY contract and edited `REQUIREMENTS.md` FR-3/FR-7 to match. Defined baselines including a
  keyword-extractor control and a tuning-disabled Day-1 model row. Called out mock mode's
  false-confidence trap (RK-6) and made M4's acceptance mutant-based rather than fixture-based.

- **Round 2 (2026-07-25) — critic pass: 74/100, 20 defects, all addressed.** Grouped by theme:
  **Pipeline correctness** — the 45 s client abort would have killed the server-side retry it was meant
  to permit, so §4.4 gained a full timeout table (35 s per call / 80 s server / 90 s client); guardrail
  order now puts O-11 first so a truncated response isn't misdiagnosed as a schema failure; the retry
  budget became a stated hard cap of 2 model calls; new §4.7 made an aborted Speechmatics job resumable
  rather than resubmitted. **Day-1 realism** — the Free plan's 1-project limit meant the planned scratch
  project didn't exist, so V1–V4 moved into the real entry project with a written credit budget and a
  pre-Aug-3 plan-tier decision (A-14); V1 failing now routes to V2/V3 as blocking; V5 gained three
  concrete branches including a written eligibility question to the organizers. **Contract completeness**
  — ADR-0's knock-on list went to ten applied edits, including an owner name and an absolute date sitting
  in the UX-SPEC wireframe that M6 pastes into a Builder prompt; `category`/`evidence`/`unclear[]` gained
  UI surfaces; `EMAIL_POLISH` was deleted as a flag with no implementation; DEPLOYMENT-CONTEXT §1.2 was
  rewritten. **Verifiability** — empty state made reachable, `typecheck` added to the gate, coverage
  globs widened, I-5/O-9/O-10 assigned to M2 with named tests, SC-11 wired into the DoD with the A-12
  attestation, malformed payloads moved out of `fixtures/`, latency moved onto `evals/latency.ts` with
  p95 suppressed below n=40, SC-B1's fairness corrected. **Scope honesty** — no webfonts in the
  prototype; audio fixtures recorded in-window (A-13).

- **Round 3 (2026-07-25) — post-PASS cleanup: 91/100, 9 residual non-blocking defects, all applied.**
  Documentation only; no architectural change.

  **The precedence sweep had a hole in it (defect 3), and it was the doc the contract lives in.**
  `design/AI-QUALITY.md` was named as the authority by ADR-0 but never itself swept, so it still carried
  an open action item ("update REQUIREMENTS.md FR-3 to match, or explicitly reject") that had been decided
  two rounds earlier, an `EMAIL_POLISH=true` spec for a feature deleted from the prototype, a superseded
  "45 s client timeout" a builder could have implemented against, and unticked handover items already
  done. All four are now corrected in place, with the resolved items marked resolved rather than removed
  so the decision trail survives. RK-8 records the miss: *the sweep must include the doc the contract
  lives in.*

  **Wireframe data was invented rather than derived (defects 1, 2, 9).** UX-SPEC §3 showed fixture 003's
  `unclear[]` entries on a fixture-001 screen while the same job's Screen 2 review panel said
  `Unclear (0)`; the dashboard header read "7 open actions" against fixtures carrying 11; and Screen 1's
  per-row count (3) contradicted Screen 3's "(6 open)" with one item ticked. Since M6 pastes these blocks
  verbatim into a Builder-agent prompt, that teaches the agent to build a screen its own seed data can
  never produce. Every count is now fixture-exact (**4 jobs, 8 findings, 11 open actions, 4 materials, 5
  unclear**), with a per-row provenance table, a new **Screen 3b** showing the zero-finding report end to
  end, and the done-state action item pulled out of the seeded wireframe into §7 where it cannot drift.
  Defect 9's zero-findings dashboard row now has a specified treatment ("– No findings", muted, no badge
  chrome) that is deliberately distinguishable from a processing row's "—", including at the ARIA level —
  "we found nothing" and "we haven't looked yet" are opposite claims and must never render identically.

  **Ownership and arithmetic tightened (defects 4, 5, 8).** §4.4's reconciliation now shows the actual
  arithmetic — 35 × 2 = 70 s fits inside AI-QUALITY §5.3's 75 s retry-path limit where 45 × 2 = 90 s would
  not — and states plainly that the 80 s/90 s figures supersede §5.3, which was updated rather than left
  to contradict. A new escalation rule fires before any timeout is touched: **a single call over 30 s on
  the Day-1 baseline means switch model, not stretch limits** (also in RK-9 and AI-QUALITY §5.3). I-7 had
  two owners across M2 and M5, which would have produced two counters that disagree; it is now solely
  `httpClient.ts` (M5), removed from M2's `guardrails.ts` list, with an M5 test asserting no duplicate
  exists.

  **Made concrete (defects 6, 7).** A-14 gained the no-version-revert argument as a second, independent
  reason to prefer the $20 tier — losing an evening to an un-undoable bad generation on Aug 8 costs more
  than $20 — plus a mechanical overrun trigger ("verification past 8 credits → upgrade or fall to §5.2
  rung 3") so the budget is a rule rather than an intention. §10 now enumerates the seven `scan:secrets`
  patterns explicitly, with the promo-code pattern deferred to Aug 3 (V6) because its shape is unknown
  and a guessed rule matches nothing — recorded as open question 6.

- **Round 4 (2026-07-25) — security-audit-driven fix, doc-level only, no architectural change.**
  `SECURITY.md`'s Frame-B review found three High findings, all in content that gets pasted verbatim into
  the native.builder build (H-1/H-2/H-3 in that audit). This plan's §5.2 rung 2 was one of the three
  locations named. Fixed here: **H-3** — rung 2 (Featherless direct-from-browser) was missing two
  load-bearing mitigations and this text now states both — (a) "funded solely by the $25 promo credit" is
  only a real spending ceiling if no payment method is attached to the account, so verifying that and
  setting a hard spend cap is now a stated precondition, not an implicit assumption; (b) rung 2 combined
  with the confirmed GitHub repo-sync integration (§5.3 V5 branch c) would commit a live, browser-exposed
  key into a public git repository, which rotation only partly remedies — this combination is now stated
  as forbidden outright. The rotation-timing contradiction (this section said "after judging",
  `hackathon/INTEGRATIONS.md` §2 agreed, but `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §9 already said
  "before recording the demo") is resolved to the stricter order — rotate the exposed key immediately
  once its verification window ends and before the demo video is recorded, then rotate every issued key
  again after judging concludes — and now reads identically in all three documents. `hackathon/`'s
  companion fixes (H-1's required per-IP/session spend guard on both Edge Functions, H-2's fail-closed
  CORS sample, and M-5's repo-root secret-scan step) live entirely in `hackathon/NATIVE-BUILDER-PLAYBOOK.md`
  and `hackathon/INTEGRATIONS.md` and are not repeated here since this plan's own text did not carry those
  defects.
