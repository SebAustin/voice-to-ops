# PLAN — Voice-to-Ops (AI Factory / Native.builder Hackathon prep)

Owner: solo. Date: 2026-07-25. Window: Aug 3–10 2026. Status: Round 1 draft.
Companions: `REQUIREMENTS.md`, `ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md`, `design/UX-SPEC.md`,
`design/AI-QUALITY.md`. Where this plan and those disagree, this plan records the decision and the
losing option is edited out of the other doc (see ADR-0).

---

## 1. Problem, goals, and what "done" means now

**Problem.** A field-service technician finishes an inspection on a roof, in gloves, and the useful
output of that visit — what's broken, how bad, what to order, who to chase — exists only as speech.
Structured forms lose to dictation on a jobsite, so the data arrives as a voice memo and dies there.

**Product.** Dictate the site note → Speechmatics transcribes → an open model on Featherless converts
the transcript into a *validated typed report* (summary, findings with severity + category + a verbatim
evidence span, action items with a due window, materials, and an explicit `unclear[]`) → dashboard of
jobs and open actions → one-click follow-up email draft. Persona: HVAC inspector.

**This repo is not the entry.** Eligibility (C-1) requires the submission be built inside
native.builder during Aug 3–10. Two deliverables *now*, both pre-window:

| # | Deliverable | Definition of done |
|---|---|---|
| A | `prototype/` — throwaway Next.js app, mock-first | REQUIREMENTS SC-1..SC-5, SC-8 all pass; `npm run lint && npm run test && npm run build` exits 0; zero network calls; zero keys |
| B | `hackathon/` — 6 planning docs | REQUIREMENTS SC-6, SC-7, SC-9, SC-10 all pass; readable standalone by a judge |

The prototype's job is to **retire risk**, not to be good software. Every hour spent on it must pay
back as a decision that build week no longer has to make: the schema, the prompt, the guardrails, the
screens, the secrets topology, the failure copy.

### 1.1 Non-goals (inherited from REQUIREMENTS §3, restated because they shape the design)

No auth (NG-1). No database (NG-2). No deploy, no hosting config, no Dockerfile, no CI provider config
(NG-3, NFR-9). No production a11y/perf/visual bar — UX-SPEC is followed for the *demo path* only (NG-4).
No email sending (NG-5). No wholesale port of this code into native.builder (NG-6). No spend, no promo
code redemption (NG-7). No app code under `hackathon/` (NG-8). Additionally, out of scope for this plan:
multi-user, realtime/streaming transcription (batch only), audio recording as a *required* path
(progressive enhancement only), i18n, and any observability backend beyond stdout + JSON result files.

---

## 2. Live environment facts (probe log)

Rule: nothing expensive-to-be-wrong gets designed on an assumption that a cheap call could have
settled. Probes below were run without credentials and at zero cost.

| # | Probed | Method | Finding | Design consequence |
|---|---|---|---|---|
| P1 | Featherless model catalogue | `GET https://api.featherless.ai/v1/models` (unauth, free) — recorded in AI-QUALITY §0, re-confirmed against featherless.ai model pages | `meta-llama/Llama-3.3-70B-Instruct` exists, class `llama33-70b`, ctx 32768, $0.65/$0.75 per 1M. `Qwen/Qwen3-32B` $0.102/$0.493. `mistralai/Mistral-Small-3.2-24B-Instruct-2506` $0.05/$0.08 | Default `FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct` (**not** the 8B in DEPLOYMENT-CONTEXT §1.2 — an 8B will not hold this schema). Qwen3-32B is the pre-agreed fallback if latency or JSON reliability disappoints |
| P2 | Featherless `/v1/chat/completions` params | featherless.ai/docs | `response_format` / `json_schema` **absent** from documented params. `seed`, `temperature`, `top_p`, `max_tokens`, `stop`, `chat_template_kwargs` documented. Native tool-calling only on Kimi-K2 + Qwen3 | Schema-in-prompt is the **primary** strategy, not constrained decoding. `response_format` is a scheduled Day-1 A/B (AI-QUALITY §2.4), never a dependency |
| P3 | Featherless token counting | featherless.ai/docs | `POST /v1/tokenize` exists | Prompt size is measured, not estimated, before the Day-1 baseline |
| P4 | Speechmatics batch API shape | docs.speechmatics.com batch guide | `POST /v2/jobs` multipart (`data_file` + JSON `config` with `type: transcription` + `transcription_config`); poll `GET /v2/jobs/{id}`; fetch `GET /v2/jobs/{id}/transcript?format=...`. Rate limit 10 jobs/s | The live `Transcriber` is a **3-call submit→poll→fetch** adapter with backoff, not one request. Interface must therefore be `Promise<TranscriptResult>` over an async job, and the mock must satisfy the same contract |
| P5 | **Speechmatics browser auth** | docs.speechmatics.com authentication + `@speechmatics/auth` npm | Speechmatics officially supports **short-lived JWT temporary keys** minted server-side from the long-lived API key (`ttl` 60–3600s), documented for the *realtime* WebSocket path | Materially changes the build-week fallback: even if we cannot proxy, Speechmatics has a sanctioned client-side pattern. **Open**: whether batch `/v2/jobs` accepts a JWT — Day-1 verification item V2 |
| P6 | Featherless browser auth | featherless.ai/docs + search | **No** temporary-key / browser-auth mechanism found; no published CORS policy | Featherless **must** be proxied server-side. This is the asymmetry that decides §5 |
| P7 | Zod version semantics | zod.dev/v4 changelog | In Zod 4 `.strict()` is **legacy** (still works, warns); current API is `z.strictObject()`. `z.number().int()` → `z.int()`. `ctx.addIssue({ code: "custom" })` still valid | AI-QUALITY §1.7's snippet compiles under Zod 4 but on the legacy path. `src/lib/report/schema.ts` ports it to `z.strictObject()` / `z.int()` **at transcription time**, keeping semantics identical. Recorded so the difference is deliberate, not drift |
| P8 | Next.js current stable | nextjs.org July 2026 security release | 16.2.11 = Active LTS (July 2026 security patches, App Router + Server Actions CVEs); 15.5.21 = Maintenance LTS | Pin `next@^16.2.11`. Do not scaffold onto a canary |
| P9 | Supabase key model | supabase.com/docs | Legacy `anon`/`service_role` keys deprecated end-2026; new `sb_publishable_…` / `sb_secret_…`. Edge Function secrets via `supabase secrets set`, never in client | Build-week proxy design uses `sb_secret_…` **inside the Edge Function only**; the browser only ever holds `sb_publishable_…` |
| P10 | native.builder capabilities | DEPLOYMENT-CONTEXT §2 (docs fetched previously) | Vite+React output only; backend services out of scope; Supabase/GitHub/OpenRouter/AI-ML-API integrations; `environment-variables`/`secrets`/`api` doc pages 404 | Secrets strategy in §5 is built as *primary + fallback + Day-1 test*, not as an assumption |

**Probes NOT yet run (and why), each with a scheduled owner and a fallback:**

| Unprobed | Why not now | When | Fallback if it fails |
|---|---|---|---|
| Local toolchain (`node -v`, `npm -v`, `npx next --version`, npm registry reachability, disk) | This planning pass has no shell | **M0, first 10 min** — commands and pass criteria in §8 M0 | Node <20.9 → install via nvm; registry blocked → stop and resolve before any other work |
| A real authenticated Featherless completion | No key exists (C-2, A-1); redeeming a promo code early violates NG-7 | **Aug 3, ≤$0.05** | Structuring stays mock; model swap to Qwen3-32B is a one-env-var change |
| A real Speechmatics batch job | Same | **Aug 3, one 30 s clip** | Text-fixture path is the demo's guaranteed input; audio becomes optional |
| Speechmatics/Featherless CORS from a browser origin | Needs a deployed origin, which needs native.builder, which is ineligible pre-window | **Aug 3, V2/V3 in §5.3** | Supabase Edge Function proxy (the primary design anyway) |

---

## 3. ADR-0 — the structuring contract (decision)

**Decision: adopt `design/AI-QUALITY.md` §1.2/§1.7 as the single authoritative schema.** `REQUIREMENTS.md`
FR-3 and FR-7 have been edited to match (changelog appended to that file).

Why AI-QUALITY wins over the FR-3 sketch: every deviation removes a place where the model can invent
content that a customer will read. `owner` is an invitation to hallucinate a person's name (also PII);
`dueDate` requires date arithmetic that is deterministic code's job, not a model's; four severities split
`low`/`medium` on a distinction with no dispatch consequence, which makes the field unreproducible *and*
ungradeable; required `evidence` makes grounding mechanically checkable (`isEvidenceGrounded`); `unclear[]`
gives the model a legal home for "I don't know", which is the single cheapest way to stop it padding a thin
transcript with invented findings. The FR-3 sketch has no compensating advantage.

**Knock-on edit required (not yet applied, owned by M3):** `design/UX-SPEC.md` §4.1 defines four severity
token triples and §7 lists four `SeverityBadge` variants. Map: `critical`→`critical` (tokens unchanged),
`high`→**`major`** (reuse the `--color-severity-high-*` values, rename the custom properties),
`medium`+`low`→**`minor`** (keep the `low` blue triple; delete the medium yellow triple). Three badges,
three token triples, no dead CSS. UX-SPEC §7's `ActionItemRow` content guideline ("— [Owner or
'Unassigned'] — due [date]") becomes "— due [dueWindow label]" and the "Unassigned" microcopy in §8 is
deleted, since `owner` no longer exists.

---

## 4. Prototype architecture

### 4.1 Component map and data flow

```mermaid
flowchart TD
  subgraph BROWSER["Browser — UNTRUSTED (no secrets ever)"]
    CAP["Capture screen<br/>UploadDropzone / RecordButton / PipelineStepper"]
    STORE["jobStore — in-memory + localStorage mirror"]
    DASH["Dashboard"]
    DET["Job Detail + EmailDraftPanel"]
  end

  subgraph SERVER["Next.js server (Route Handlers) — TRUSTED (holds keys)"]
    RT["POST /api/transcribe"]
    RS["POST /api/structure"]
    ENV["env.ts — Zod-validated config, fail-fast"]
    GI["Input guardrails I-1..I-7"]
    GO["Output guardrails O-1..O-11 + retry-once"]
  end

  subgraph ADAPTERS["Provider adapters (interface + 2 impls each)"]
    TM["MockTranscriber<br/>fixture lookup"]
    TL["SpeechmaticsTranscriber<br/>submit -> poll -> fetch"]
    SM["MockStructurer<br/>returns fixture.gold verbatim"]
    SL["FeatherlessStructurer<br/>POST /v1/chat/completions"]
  end

  subgraph EXT["External — UNTRUSTED responses"]
    SPX["Speechmatics /v2/jobs"]
    FTH["Featherless /v1/chat/completions"]
  end

  CAP -->|"audio file or fixtureId"| RT
  RT --> GI --> TM
  GI --> TL --> SPX
  RT -->|"TranscriptResult"| CAP
  CAP -->|"transcript text"| RS
  RS --> GI2["I-1..I-5 on transcript"] --> SM
  GI2 --> SL --> FTH
  SL --> GO
  SM --> GO
  GO -->|"Ok(StructuredReport) | Err(StructuringError)"| CAP
  CAP -->|"Save Job"| STORE
  STORE --> DASH
  STORE --> DET
  DET -->|"pure fn, no network"| EMAIL["renderEmail(report)"]
  ENV -.-> RT
  ENV -.-> RS
```

**Trust boundaries.** (1) Browser ↔ server: the browser is treated as hostile input; route handlers
validate their request bodies with Zod and cap upload size/MIME. (2) Server ↔ provider: API keys live
only in the server process, read once through `env.ts`; they are never returned in a response and never
logged. (3) Provider response ↔ app: **model output is untrusted data until it has passed
`structuredReportSchema` + the grounding checks** — this is the whole point of FR-4. (4) Transcript ↔
prompt: the transcript is data confined between `<<<TRANSCRIPT` markers, marker strings stripped from the
input (I-5), no tools/retrieval on the call (I-6), so a successful injection's blast radius is capped at
"a wrong report", which the schema and grounding checks then catch.

**Why the pipeline runs server-side even though NG-1/NG-2 say this is a toy:** it is the cheapest way to
make the prototype an honest rehearsal of build week. `POST /api/transcribe` and `POST /api/structure` map
**1:1 onto two Supabase Edge Functions** in §5. If the prototype called the providers from the browser,
the playbook would be describing an architecture nobody had ever run.

### 4.2 Interfaces (the load-bearing contracts)

```ts
// src/lib/providers/types.ts
export type Result<T> = { ok: true; value: T } | { ok: false; error: PipelineError };

export interface Transcriber {
  transcribe(input: { kind: "fixture"; fixtureId: string }
           | { kind: "audio"; bytes: Uint8Array; mimeType: string; filename: string }
  ): Promise<Result<{ transcript: string; provider: "mock" | "speechmatics"; ms: number }>>;
}

export interface Structurer {
  structure(input: { transcript: string; fixtureId?: string }
  ): Promise<Result<{ report: StructuredReport; attempts: 1 | 2; warnings: Warning[]; ms: number }>>;
}
```

Expected failures are values (`Result`), not exceptions — the UI must render two *distinct* error states
(UX-SPEC §5.3) and a thrown error loses that distinction. Only programmer errors throw.
`getTranscriber()` / `getStructurer()` in `factory.ts` are the **only** place that reads mode, satisfying
SC-5 by code review: one file, two switches.

### 4.3 File layout (feature-organized, every file < 400 lines)

```
prototype/
  package.json  tsconfig.json  next.config.ts  eslint.config.mjs
  vitest.config.ts  playwright.config.ts  .env.example  README.md
  fixtures/hvac-00{1,2,3,4}-*.json          # AI-QUALITY §3, lifted verbatim
  fixtures/audio/README.md                   # how to record the 4 transcripts in build week
  evals/{grade.ts,run.ts,mutants.ts}  evals/results/.gitkeep
  src/app/{layout.tsx,page.tsx,globals.css}
  src/app/jobs/new/page.tsx      src/app/jobs/[id]/page.tsx
  src/app/api/transcribe/route.ts  src/app/api/structure/route.ts  src/app/api/health/route.ts
  src/features/capture/{CaptureScreen.tsx,UploadDropzone.tsx,RecordButton.tsx,
                        PipelineStepper.tsx,useCapturePipeline.ts,capture.css}
  src/features/dashboard/{DashboardScreen.tsx,JobRow.tsx,DashboardEmpty.tsx,dashboard.css}
  src/features/report/{ReportView.tsx,FindingCard.tsx,SeverityBadge.tsx,ActionItemRow.tsx,
                       MaterialsTable.tsx,TranscriptPanel.tsx,report.css}
  src/features/email/{EmailDraftPanel.tsx,email.css}
  src/features/jobs/{types.ts,jobStore.ts,useJobs.ts,openActions.ts}
  src/lib/report/{schema.ts,prompts.ts,guardrails.ts,grounding.ts,dueWindow.ts,emailTemplate.ts}
  src/lib/providers/{types.ts,factory.ts,mockTranscriber.ts,speechmaticsTranscriber.ts,
                     mockStructurer.ts,featherlessStructurer.ts,httpClient.ts}
  src/lib/{config/env.ts,fixtures/index.ts,log.ts}
  src/components/ui/{Button.tsx,StatusChip.tsx,Toast.tsx}
  src/styles/tokens.css                      # UX-SPEC §4 custom properties, verbatim
  e2e/demo.spec.ts
```

Unit tests are colocated (`schema.test.ts` next to `schema.ts`); `fixtures.test.ts` and `grader.test.ts`
sit beside the things they guard. Only the Playwright spec lives apart, because it needs a running server.

### 4.4 Pipeline control flow and the retry rule

Client orchestrates two sequential `fetch` calls and drives the four-step stepper locally
(`upload → transcribing → structuring → ready`). No SSE/streaming: two request lifecycles map exactly
onto the four steps, and streaming would be pure complexity for a local demo. Each fetch gets an
`AbortController` — 60 s transcribe, 45 s structure (AI-QUALITY §5.3 p95 25 s + headroom); a timeout is a
visible error, never a silent hang.

Retry is **server-side and exactly once**, inside `/api/structure`: parse → schema → null-scan →
placeholder-scan → truncation check. First failure sends AI-QUALITY §2.3's repair message with the
flattened Zod issues (max 10). Second failure returns `Err(StructuringError)` carrying the validator
message and the raw model text; the UI renders UX-SPEC §5.3's "didn't come back in the expected format"
panel with **[Retry structuring]** (re-runs structuring only, not upload) and **[View raw output ▾]**.
Never a partial render (O-6). Grounding failures are `warnings`, not errors — report renders with badges.

### 4.5 Persistence decision — in-memory store + localStorage mirror

Chosen over a JSON file on disk. Rationale: (a) NG-2 forbids real persistence, and a file write needs a
server route + `fs`, which is more code for less value; (b) a file accumulates state across demo runs, so
the "one command, zero config, deterministic" promise (SC-1, NFR-7) rots — localStorage plus a visible
**Reset demo data** control keeps the demo re-runnable in one click; (c) native.builder output is
client-only Vite+React, so a client-owned store is what actually transplants (UX-SPEC §9); (d) a
server-side in-memory Map is lost on every Next dev hot reload, which would look like a bug mid-demo.
Trade-off accepted: the store is client-only, so the dashboard and detail pages are client components and
hydrate from localStorage in an effect (seeded from fixtures when empty). Cost: a one-frame skeleton on
first paint. Fine for NG-4.

### 4.6 Env contract

`DEPLOYMENT-CONTEXT` §1.2 specifies a single `MOCK_MODE`; FR-9 specifies per-provider vars. Both are
supported with documented precedence: **per-provider var wins; `MOCK_MODE` is the default for any provider
that doesn't set one; absent everything, mock.** `env.ts` parses with Zod at first import and fails fast
with a readable message (e.g. "FEATHERLESS_MODE=live requires FEATHERLESS_API_KEY").

```bash
MOCK_MODE=true                       # global default
SPEECHMATICS_MODE=                   # mock | live  (overrides MOCK_MODE)
SPEECHMATICS_API_KEY=
SPEECHMATICS_API_URL=https://asr.api.speechmatics.com/v2
FEATHERLESS_MODE=                    # mock | live  (overrides MOCK_MODE)
FEATHERLESS_API_KEY=
FEATHERLESS_API_URL=https://api.featherless.ai/v1
FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct   # P1; NOT the 8B
EMAIL_POLISH=false                   # AI-QUALITY §2.5 optional polish pass
MAX_LLM_CALLS_PER_SESSION=25         # I-7 credit guard
NEXT_PUBLIC_APP_NAME=Voice-to-Ops
```

No `NEXT_PUBLIC_*` variable ever holds a key — enforced by a lint rule *and* a unit test on `env.ts`.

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

Why this is primary: Supabase is the *one* integration native.builder is confirmed to support (§2.6), its
Edge Functions are server-side Deno with a first-class secret store (`supabase secrets set`, P9), and they
control their own CORS headers — which simultaneously solves the key-exposure problem **and** the CORS
problem in one move. The two functions are line-for-line the same logic as the prototype's two route
handlers (§4.1), so build week is a port of proven code, not a design exercise. Keys held: browser gets
`sb_publishable_…` only; `sb_secret_…` and both provider keys stay in the function environment.

### 5.2 Fallback — direct browser calls, only if CORS allows

If native.builder cannot reach Supabase Edge Functions in-window, fall back to browser `fetch`, ranked:

1. **Speechmatics via temporary JWT (P5)** — a 60 s token minted from the API key. Sanctioned by the
   vendor; the long-lived key is never shipped. *But* it still needs somewhere to mint the token, so this
   only helps if a minimal mint endpoint exists (Edge Function, or a hand-run one-off). Verify whether
   batch `/v2/jobs` accepts a JWT at all (V2) — documented for realtime WebSocket only.
2. **Featherless direct from browser** — key would sit in the shipped bundle. Accept **only** as a
   demo-day last resort, and only with: a key funded solely by the $25 promo credit, no other scope
   (A-7), rotation/revocation immediately after judging, and an explicit line in `INTEGRATIONS.md` and the
   demo notes saying the key is exposed and why. Never present this as the production design.
3. **Pre-recorded pipeline** — if both fail, the demo runs against pre-computed transcripts and reports
   (the fixtures) with live mode shown as a scripted single call. Honest, and it still demonstrates the
   workflow. This is the floor: **the demo cannot fail because of the secrets question.**

### 5.3 Day-1 verification checklist (Aug 3, in order, timeboxed 90 min)

| # | Question | Test | If NO |
|---|---|---|---|
| V1 | Can a native.builder app call a Supabase Edge Function? | Scratch project, one function returning `{ok:true}`, call it from the app | Go to V4 |
| V2 | Does Speechmatics batch accept a temporary JWT? | Mint JWT, `POST /v2/jobs` with it | Use long-lived key inside the Edge Function only |
| V3 | Do Speechmatics + Featherless allow browser-origin requests? | `fetch` from the published preview origin, check preflight | Proxy is mandatory, not optional |
| V4 | Can the Builder agent generate a working `MediaRecorder`? | Prompt for it, test on the published URL | Upload-only (UX-SPEC already makes record progressive-enhancement) |
| V5 | Can the account publish a *public* URL? | Publish, open in incognito (A-8) | Escalate immediately — this blocks the whole submission |
| V6 | How are the promo codes delivered/redeemed? | Check lablab/Discord comms | Stay in mock mode; the fixtures carry the demo |

Every one of these has a fallback above, so no single NO stops the build. `INTEGRATIONS.md` is written
with these six as its opening section, answers filled in on Day 1.

---

## 6. Tech choices — each with the rejected alternative

| Choice | Why | Rejected alternative & trade-off |
|---|---|---|
| **Next.js 16.2.11 (App Router) + TS strict** | Mandated by NFR-1; Route Handlers give a real server boundary for keys with zero extra infra; pinned to Active LTS after the July 2026 security release (P8) | *Vite + React* (matches native.builder exactly) — rejected: no server boundary, so the prototype could not rehearse the proxy topology, which is the highest-value thing it validates. UX-SPEC §9 already forbids Next-only primitives, so portability is preserved anyway |
| **TypeScript over the repo-default Python + LangGraph** | The output must transplant into native.builder's Vite+React, and UX-SPEC/AI-QUALITY are written as TS. A Python service would be a second language nobody carries into build week | *Python + LangGraph* — rejected: LangGraph earns its keep on multi-step agentic control flow with branching/state. This pipeline is **two sequential calls with one retry** — a graph framework here is ceremony, and it cannot cross into a client-only Vite app |
| **Featherless (open models) over the repo-default Anthropic API** | Hackathon partner credit ($25) and the "open model" story judges will score under Application of Technology; AI-QUALITY §0 already priced and probed it | *Anthropic API* — genuinely better at constrained JSON and would need less guardrail work. Rejected: no partner credit, weaker fit with the event's framing, and NG-7 forbids spend. **Documented trade-off: we are paying for the open-model story in JSON-reliability risk, which is exactly what Gate A measures** |
| **`meta-llama/Llama-3.3-70B-Instruct`** | P1: 32k ctx, $0.65/$0.75, strong instruction-following at ~$0.0015/report | *Qwen3-32B* (cheaper, faster, native tool-calling) — held as the pre-agreed fallback, switchable by one env var, decided by Gate A + latency on Day 1. *8B* — rejected outright; will not hold this schema |
| **Schema-in-prompt, not `response_format`** | P2: the param is undocumented on Featherless; a demo four days out cannot depend on an unverified feature. Also portable to native.builder where we may not control the request body | *JSON-schema constrained decoding* — strictly better *if* supported. Kept as a scheduled Day-1 A/B (AI-QUALITY §2.4), adopted only if it strictly dominates |
| **Zod 4 `z.strictObject()`** | Runtime validation at the boundary (FR-4); strict mode surfaces model drift instead of absorbing it; P7 says `.strict()` is the legacy path in Zod 4 | *Ajv + JSON Schema* — more portable across languages, but no type inference and a worse error surface for the retry message. *`.strict()` chain* — works, but warns; use the current API |
| **`Result<T>` unions over thrown errors** | Two distinct error states in the UI (UX-SPEC §5.3) must survive the call boundary | *try/catch* — collapses "transcription failed" and "malformed AI output" into one catch block, which is exactly the distinction FR-4 cares about |
| **In-memory + localStorage** | §4.5 | *JSON file*, *SQLite*, *Supabase* — all violate NG-2 and break demo repeatability |
| **Vitest + Playwright (one smoke)** | Vitest is native to the Vite/TS toolchain and fast; one Playwright spec proves the demo path end-to-end without a visual-regression suite (NG-4 excludes it) | *Jest* — slower, more ESM friction with Next 16. *Full Playwright suite* — out of scope for a throwaway |
| **Plain CSS custom properties + CSS Modules** | UX-SPEC §4 tokens paste in verbatim and paste *out* verbatim into a Builder-agent prompt | *Tailwind* — rejected: the token block is the artifact we hand native.builder; a utility layer would have to be translated, and house rules warn against default-template look |
| **No Anthropic/LangGraph/Snowflake/dbt/Tableau anywhere** | There is no warehouse, no BI surface, and no multi-agent orchestration in this product | Named for completeness: the repo defaults don't fit a single-LLM-call client-side field-ops tool. Deviations justified per row above |

---

## 7. Baselines (for every comparative success criterion)

Any claim of the form "X is better" must name its baseline, and the baseline must be a real attempt with
tuning off. Three comparative criteria exist; each gets a frozen baseline row recorded in
`evals/results/` before any tuning happens.

| Criterion | Baseline (the thing we must beat) | How it is measured | Fairness rule |
|---|---|---|---|
| **SC-B1 — "the LLM structurer beats a rules-based extractor"** | `evals/baselines/keywordExtractor.ts`: a genuine deterministic extractor — HVAC keyword lexicon (≈60 terms) → finding descriptions, severity by keyword tier, materials by noun+number regex, summary = first two sentences of the transcript. It must be a *good-faith* implementation (a documented lexicon, tuned once against fixture 001/002), **not** a strawman that returns empty | Run through the **same** `evals/grade.ts` grader, same fixtures, same field-level scoring. Report both scores side by side | The extractor is tuned on 001/002 and scored on all four, so it gets a fair shot. Expected and *interesting* result: it does fine on 001/002 and fails 003 (matches "burnout"/"contactor" — the negation and hypothetical traps) and 004. If it doesn't fail those, the AI-fit claim in AI-QUALITY §6 is wrong and the plan changes |
| **SC-B2 — "prompt/model change improved quality"** | Day-1 frozen row: `meta-llama/Llama-3.3-70B-Instruct`, AI-QUALITY §2.2 prompt **as written**, `temperature 0`, `seed 7`, **retry disabled, O-9 due-window auto-correction disabled, grounding warnings recorded but not corrected**, 3 runs × 4 fixtures | Same grader; Gate A pass/fail plus the Gate B field means; written to `evals/results/<iso>-<model>-baseline.json` | "Tuning disabled" is explicit: no retry, no auto-correct, no post-processing. Later configs are compared to that file, not to memory. A change that only wins *with* retry enabled is reported as "wins with retry", not "wins" |
| **SC-B3 — "the optional email polish is worth it"** | The deterministic template output (AI-QUALITY §2.5), which is by construction 100% faithful | Content-preservation check: every finding head-noun, material item, and quantity present. Plus a manual 4-fixture read | The template is the control and always available; polish must be *strictly* better on readability while scoring 100% on preservation, else `EMAIL_POLISH` stays `false`. Losing ties go to the template |

Non-comparative criteria (SC-1..SC-11 in REQUIREMENTS) are absolute and need no baseline. Gate A/B
thresholds (AI-QUALITY §5.2) are absolute floors, independent of these baselines.

---

## 8. Build plan — milestones in dependency order

Thinnest runnable slice first: M1 gets a green pipeline on an empty app; M2 is the *entire* product loop
in mock mode with unstyled markup. Everything after M2 is enrichment of a thing that already runs.
Estimates assume solo, part-time, pre-window.

**M0 — Preflight probes (30 min, blocks everything).**
Run and record in `ASSUMPTIONS.md`: `node -v` (expect ≥20.9 for Next 16), `npm -v`, `npm ping`,
`npx --yes next@16.2.11 --version`, `df -h .`, and — because the repo path contains a space — verify
`npm run` scripts execute from `"$PWD"` correctly with a `echo "$PWD"` smoke script.
**Accept:** all six commands recorded with actual output; any failure resolved before M1 starts.

**M1 — Scaffold + green gate (2 h).**
`create-next-app` (TS, App Router, no Tailwind) into `prototype/`; pin `next@^16.2.11`, `zod@^4`;
`vitest.config.ts` with v8 coverage thresholds (80% on `src/lib/**`); ESLint flat config + a custom rule
banning `NEXT_PUBLIC_*` in key-named vars; `.env.example` per §4.6; `.gitignore` covering `.env*` except
`.env.example`; `src/styles/tokens.css` from UX-SPEC §4 verbatim; one trivial passing test.
**Accept:** `npm run lint && npm run test && npm run build` exits 0 with zero warnings; `git status` clean
of any `.env.local`; `rg -i "sk-|api[_-]?key\s*=\s*['\"]" prototype/` returns nothing.

**M2 — Mock pipeline end-to-end (4 h) — the thinnest runnable slice.**
Fixtures lifted verbatim from AI-QUALITY §3; `schema.ts` (Zod 4 port per P7); `prompts.ts`;
`guardrails.ts` (I-1..I-4, O-1..O-6); `grounding.ts`; `factory.ts` + both mock adapters; both route
handlers; a deliberately ugly capture page → report render.
**Accept:** `npm run demo` starts the app; selecting each of the 4 fixtures produces a rendered report;
mock output is byte-identical to `gold` for all four (Gate A8); a fixture with a hand-corrupted gold
produces the *error* panel, not a partial render; zero network requests observed in the Network tab.

**M3 — Screens, states, and styling (5 h). Depends on M2.**
All four UX-SPEC surfaces; PipelineStepper with its four × four states and `aria-live` region; both error
copies; dashboard with open-action counts; email slide-over with copy-to-clipboard; job store +
Reset control; **apply the ADR-0 severity-token edit to UX-SPEC and `tokens.css` together**.
**Accept:** every state in UX-SPEC §5 reachable in the running app (empty / processing / both errors /
success), demonstrated by the Playwright smoke plus a manual checklist; keyboard-only completion of
capture→save→email→copy; no file over 400 lines.

**M4 — Eval harness (3 h). Depends on M2 (not M3).**
`evals/grade.ts` (AI-QUALITY §5.1 matching + scoring), `evals/run.ts` (gates, JSON output to
`evals/results/`), `evals/baselines/keywordExtractor.ts` (§7 SC-B1), `fixtures.test.ts` (§4.4 hygiene),
`grader.test.ts`.
**Accept — and read this carefully:** in mock mode `produced === gold`, so Gate A passing is *trivial* and
proves nothing about the model. The real acceptance bar is therefore: (a) `evals/mutants.ts` generates 8
perturbed reports — dropped critical finding, severity downgrade, invented "compressor burnout" finding,
ungrounded evidence quote, `null` in an optional field, extra key, unresolvable `relatedFindingIds`,
padded `unclear[]` — and the grader **fails the right gate for each one** (A3/A4/A5/A6 by name);
(b) the keyword baseline runs and scores; (c) `npm run eval` writes a results file. Gate A against a real
model is an **Aug 3** activity, not a prep-phase claim.

**M5 — Live adapters, code-complete/untested (3 h). Depends on M2.**
`speechmaticsTranscriber.ts` (submit → poll with capped exponential backoff → fetch transcript, per P4),
`featherlessStructurer.ts` (chat completions, `temperature 0`, `seed 7`, `max_tokens 1200`, the O-11
`finish_reason === "length"` retry at 1800), `httpClient.ts` (timeout, one retry on 5xx/429 with
`Retry-After`, redacted logging, I-7 call counter).
**Accept:** live paths are exercised only against a local mock HTTP server (`msw` or a Vitest fetch stub)
asserting exact request shape — URL, headers, body, poll loop, backoff; `FEATHERLESS_MODE=live` without a
key fails fast with a readable message; SC-5 verified by inspection (mode read in `factory.ts` only).
**Explicitly untested against the real APIs** — that is the Aug 3 job, and the plan says so rather than
pretending otherwise.

**M6 — `hackathon/` package (4 h). Parallel to M3–M5; only needs M2's decisions.**
Six docs per FR-11..FR-16. `INTEGRATIONS.md` opens with the §5.3 V1–V6 table and carries §5's primary/
fallback secrets strategy. `NATIVE-BUILDER-PLAYBOOK.md` carries the FR-1..FR-7 → build-step mapping table
(SC-6) and quotes UX-SPEC §3 wireframes and §4 tokens as literal prompt input. `TIMELINE.md` front-loads
V1–V6 into Aug 3 morning and reserves Aug 9 as buffer, Aug 10 for recording + submission.
**Accept:** SC-6, SC-7, SC-9, SC-10 verified by reading; every FR-1..FR-7 row has a non-empty build step;
`SUBMISSION-CHECKLIST.md` has one checkbox per C-5 artifact plus the eligibility line.

**Cut order if time runs short (cut scope, not quality):** RecordButton → email polish flag → keyword
baseline (SC-B1) → dashboard styling polish. Never cut: the 4 fixtures, the guardrails, the error states,
M6.

---

## 9. Testing and verification

CI-equivalent (no CI provider is configured — NG-3): **`npm run lint && npm run test && npm run build`**,
plus `npm run test:e2e` and `npm run eval` run manually before each commit that touches them.

| Layer | Tool | What it covers | Bar |
|---|---|---|---|
| Unit | Vitest | `schema.ts` (valid/invalid), `guardrails.ts` (**8 malformed-output cases — missing key, bad enum, `null`, extra key, unresolvable id, prose-wrapped, fenced, truncated** — satisfies SC-3), `grounding.ts`, `dueWindow.ts`, `emailTemplate.ts` snapshot per fixture, `env.ts` precedence + fail-fast, `jobStore`/`openActions` | ≥80% on `src/lib/**` (NFR-5), enforced by `vitest --coverage` thresholds so it fails the build, not a report nobody reads |
| Adapter | Vitest + fetch stub | Mock adapters return `gold` byte-identically; live adapters produce the exact HTTP shape from P1/P4 without network | Every live adapter has a request-shape test |
| Fixture hygiene | Vitest | AI-QUALITY §4.4: no PII patterns; **every `gold.evidence` passes `isEvidenceGrounded` against its own transcript**; gold parses against the schema; length bounds; id sequences resolve | Cheapest test in the suite; catches the "someone edited a transcript and silently invalidated a gold quote" failure |
| Grader | Vitest | 8 mutants → correct gate failures (§8 M4) | A grader that never fails anything is worse than no grader |
| E2E smoke | Playwright, 1 spec | Mock-mode demo path: dashboard → new job → fixture 001 → stepper reaches Ready → report shows 5 findings / 1 critical → save → detail → email panel → copy. Plus one negative: corrupted fixture → error panel with raw-output disclosure | Runs headless in `npm run test:e2e`; the demo path can never silently break |
| Manual | Checklist in `prototype/README.md` | Keyboard-only pass; `prefers-reduced-motion`; all UX-SPEC §5 states | Demo-path only (NG-4) |

Not built, deliberately: visual regression, cross-browser matrix, Lighthouse budgets, load testing — all
excluded by NG-4 for a throwaway. If the native.builder entry needs them, they are build-week concerns.

---

## 10. Security

- **Secrets.** No key in the repo, ever (NFR-3). `.gitignore` covers `.env*` except `.env.example`.
  Keys are read once in `env.ts` and used only inside route handlers; `/api/health` returns mode + model
  name and **never** a key or a key prefix. `httpClient.ts` redacts `Authorization` before any log line.
  A repo-local script `npm run scan:secrets` greps tracked files for provider key patterns and fails
  non-zero (repo-owned tooling only — no remote script execution, per NFR-1/house hook rules).
- **Prompt injection.** The transcript is the untrusted payload. Contained between `<<<TRANSCRIPT`
  markers in the *user* message; literal marker strings stripped from input (I-5); system prompt rule 14
  declares the transcript to be data; **no tools, no function calling, no retrieval, no URL fetch** on the
  call (I-6). Blast radius is capped at "produces a wrong report", which the schema + grounding checks
  catch. Documented in `INTEGRATIONS.md` so build week doesn't quietly add a tool call.
- **PII.** R10 forbids names/phones/emails/companies in output; O-10 scans and redacts to `[redacted]`
  before render and logs every hit; fixture hygiene asserts no PII in the fixtures themselves.
- **Input validation at every boundary.** Route handler bodies parsed with Zod; upload capped
  (≤25 MB, allowlist `audio/mpeg|wav|mp4|m4a|x-m4a`, extension *and* MIME checked); I-1/I-2/I-4 transcript
  bounds; **transcripts are never silently truncated** — over-length is a visible BLOCK, because a
  dropped tail is a dropped critical finding.
- **Spend guard.** `MAX_LLM_CALLS_PER_SESSION=25` (I-7) protects the $25 credit from a render loop;
  the counter logs remaining budget on every call.
- **Rendering.** Model text is rendered as text nodes only — no `dangerouslySetInnerHTML` anywhere,
  enforced by an ESLint rule (`react/no-danger`: error). The email body is plain text.
- **Build week.** §5: browser holds `sb_publishable_…` only; provider keys live in Edge Function secrets.
  If the §5.2 fallback #2 is ever used, the key is promo-funded, narrowest scope (A-6/A-7), rotated
  immediately after judging, and the exposure is written down in `INTEGRATIONS.md`.
- Out of scope by NG-1: authn/authz, CSRF, rate limiting beyond the in-process call cap, CSP hardening
  (a basic `next.config.ts` header set is included anyway — it is three lines).

## 11. Observability

Designed in, sized for a prototype: **structured JSON to stdout, plus durable eval artifacts.**
`src/lib/log.ts` emits one line per event with `{ ts, requestId, event, mode, model, ms, ...fields }`.
Events: `pipeline.transcribe.{start,ok,err}`, `pipeline.structure.{start,ok,retry,err}`,
`guardrail.{id}.hit`, `grounding.warn`, `pii.redacted`, `budget.remaining`. Mock adapters log the
`[MOCK] …` prefixes DEPLOYMENT-CONTEXT §1.3 asks for, so it is obvious on screen that no traffic left the
machine. A `requestId` is generated per pipeline run and echoed to the client, so a UI error can be traced
to its log line. Every eval run writes `evals/results/<iso>-<model>.json` (per-field scores, gate results,
latency, token counts, config) — a model swap becomes a diff, not an argument (AI-QUALITY §5.2). The UI
surfaces per-step elapsed ms under the stepper in dev, which is also how the p50/p95 targets get checked.
No hosted APM, no tracing backend, no metrics store — none of it survives contact with build week.

---

## 12. Risks and mitigations

| # | Risk | L×I | Mitigation | Trigger → fallback |
|---|---|---|---|---|
| RK-1 | **Open-model JSON reliability.** Llama 3.3 has no native tool-calling on Featherless and `response_format` is undocumented (P2); mid-size models emit `null`, placeholders, fences, extra keys | H×H | Schema-in-prompt with a worked example; strict Zod; O-1 fence stripping; O-4/O-5 null & placeholder scans; one structured retry with only the failing issues; Gate A2 (≥10/12 first-pass) is the tripwire | Gate A fails on Aug 3 → switch `FEATHERLESS_MODEL` to `Qwen/Qwen3-32B` (native tool-calling family, cheaper, faster) — one env var. Still failing → adopt `response_format` if the §2.4 A/B says it works |
| RK-2 | **native.builder capability unknowns** — audio, secrets, CORS, publish scope | H×H | §5.3 V1–V6, timeboxed to Aug 3 morning, each with a written fallback; UX-SPEC already makes recording progressive enhancement and upload the guaranteed path | V4 no → upload-only. V1 no → §5.2 ladder. V5 no → escalate same morning; it blocks C-5 |
| RK-3 | **Promo codes TBA** (C-2, R-1) — may arrive late or mid-window | M×H | Entire prototype and demo run in mock mode with zero keys; fixtures are demo-grade content, not placeholders | Codes late → build and record the demo in mock mode, splice a live call in when keys land. Codes never arrive → the demo still runs; `INTEGRATIONS.md` states which legs were live |
| RK-4 | **Solo time budget** (C-3, R-5) — 21 h of prep milestones plus a week of build, part-time | H×M | Vertical slices: M2 is a complete working product; M3–M6 are enrichment. M6 parallelizes. Explicit cut order in §8 | Behind after M2 → cut in the §8 order. Behind in-window → cut the email draft last-first (A-9) |
| RK-5 | **Fixture-vs-real-audio gap** (R-4) — mock transcripts are clean prose; real field audio is noisy, disfluent, accented | M×H | Fixtures are deliberately written *as speech* (fillers, self-corrections, restarts) so the structurer is already trained against disfluency. `fixtures/audio/README.md` specifies recording all four transcripts as audio during build week for a Speechmatics spot-check | STT quality poor on Aug 3 → demo the upload path with a clean recording; the text-fixture path remains the guaranteed demo input |
| RK-6 | **Mock mode gives false confidence.** `produced === gold` makes every gate pass trivially | M×H | Named explicitly in M4's acceptance criteria; grader is validated by 8 mutants, not by fixtures it can't fail; §7 forbids calling a mock-mode Gate A pass a model result | Any doc or demo claiming "eval passes" pre-window must say "mock mode, grader validated by mutants" |
| RK-7 | **Credit exhaustion** ($25 / $50) during iterative build-week testing | M×M | Mock mode is the default for all UI iteration; I-7 per-session cap; a full eval suite is ~$0.02 (AI-QUALITY §5.3), so the budget is ~1,000 suites — the risk is a loop, not the eval | Budget log crosses 50% → live calls restricted to scripted checkpoints |
| RK-8 | **Two schemas drift apart** (AI-QUALITY vs REQUIREMENTS vs UX-SPEC severity tokens) | M×H | ADR-0 names one authority; REQUIREMENTS is already edited; the UX-SPEC token edit is an M3 acceptance criterion; `schema.ts` is the single runtime source and fixtures are tested against it | Any future contract change edits `schema.ts` + AI-QUALITY together in one commit, or it doesn't ship |
| RK-9 | **Latency makes the demo feel broken** — 70B p50 ≥12 s, p95 ≤25 s | M×M | Determinate 4-step stepper with live per-step copy (never a bare spinner); 45 s abort with a retry affordance | Feels slow on Aug 8 → switch to `qwen3-32b` (cheaper *and* faster), not prompt surgery |
| RK-10 | **Next 16 / Zod 4 version friction** (App Router + Server Actions CVEs patched July 2026; Zod 4 legacy `.strict()`) | L×M | P7/P8 pin exact versions and record the API deltas up front; M1's green gate catches breakage on an empty app, before there's code to debug | Scaffold fails on 16.2.11 → drop to 15.5.21 Maintenance LTS (App Router is stable there); record the deviation in ASSUMPTIONS.md |

---

## 13. Open questions (owner + deadline)

1. Does Speechmatics batch `/v2/jobs` accept a temporary JWT, or is it realtime-only? → V2, Aug 3.
2. Does `response_format` work on Featherless for Llama 3.3? → AI-QUALITY §2.4 A/B, Aug 3, ~$0.05.
3. Can native.builder call a Supabase Edge Function? → V1, Aug 3.
4. Free-tier native.builder credits (50, one-time): enough for a week of iteration? → check on Aug 3;
   if the burn rate implies otherwise, the $20 Builder plan is the decision to put to the user.
5. Should the audio fixtures be recorded before Aug 3? Doing so costs nothing and de-risks RK-5, but
   transcribing them costs credit — record now, transcribe in-window.

---

## Revision log

- **Round 1 (2026-07-25) — initial draft.** Probed the live environment (P1–P10: Featherless model
  catalogue and params, Speechmatics batch shape and temporary-JWT auth, Zod 4 API deltas, Next.js LTS
  after the July 2026 security release, Supabase key migration) and let the findings drive the design —
  most consequentially P5/P6, whose asymmetry (Speechmatics has a sanctioned browser-auth path,
  Featherless does not) produced the §5 secrets ladder. Recorded ADR-0 adopting the AI-QUALITY contract
  and edited `REQUIREMENTS.md` FR-3/FR-7 plus a changelog line to match; flagged the consequent UX-SPEC
  severity-token edit as an M3 acceptance criterion. Defined three explicit baselines (§7) including a
  good-faith keyword extractor and a tuning-disabled Day-1 model row. Called out mock mode's
  false-confidence trap (RK-6) and made M4's acceptance criterion mutant-based rather than
  fixture-based.
</content>
