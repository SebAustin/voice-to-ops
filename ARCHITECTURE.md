# Architecture — Voice-to-Ops prototype

This describes the system as it actually runs in `prototype/`, and how it maps onto the build-week
target. For the full reasoning behind each decision, jump to the cited `PLAN.md` section. A
newcomer should be able to read this file top to bottom and understand the whole system.

## 1. What the pipeline actually does

One job = one voice note in, one structured report + email draft out. Two sequential HTTP calls
drive a four-step UI stepper (`upload → transcribing → structuring → ready`) — no streaming, no
SSE, because two request lifecycles map exactly onto four visible steps (`PLAN.md` §4.4).

```
capture (fixture/audio) ──▶ POST /api/transcribe ──▶ transcript
                                                          │
                                                          ▼
                                              POST /api/structure ──▶ structured report
                                                                          │
                                                                          ▼
                                                        dashboard + job detail (client store)
                                                                          │
                                                                          ▼
                                                        renderEmail(report) — pure fn, no network
```

`renderEmail` is a deterministic template, not an LLM call — no `EMAIL_POLISH` flag exists in this
prototype's env contract (`REQUIREMENTS.md` FR-7). It is the only place model-influenced text
reaches a human-editable outbound channel, and it stays a pure function on purpose.

## 2. Component map and trust boundaries

```mermaid
flowchart TD
  subgraph BROWSER["Browser — untrusted, no secrets ever"]
    CAP["Capture screen"]
    STORE["jobStore — in-memory + localStorage mirror,\nstarts empty, seeded only on demand"]
    DASH["Dashboard"]
    DET["Job Detail + EmailDraftPanel"]
  end

  subgraph SERVER["Next.js Route Handlers — trusted, holds keys"]
    RT["POST /api/transcribe"]
    RS["POST /api/structure"]
    ENV["env.ts — Zod-validated, fail-fast"]
    GI["Input guardrails (guardrailsInput.ts)"]
    GO["Output guardrails (guardrailsOutput.ts,\nguardrailsPostCheck.ts)"]
  end

  subgraph ADAPTERS["Provider adapters — one interface, two impls each"]
    TM["mockTranscriber"]
    TL["speechmaticsTranscriber\n(submit / poll / fetch, resumable)"]
    SM["mockStructurer (returns fixture.gold)"]
    SL["featherlessStructurer\n(<=2 model calls per request)"]
  end

  subgraph EXT["External — untrusted responses"]
    SPX["Speechmatics /v2/jobs"]
    FTH["Featherless /v1/chat/completions"]
  end

  CAP -->|"audio, fixtureId, or resume jobId"| RT
  RT --> GI --> TM
  GI --> TL --> SPX
  RT -->|"transcript"| CAP
  CAP -->|"transcript text"| RS
  RS --> GI2["input guardrails on transcript"] --> SM
  GI2 --> SL --> FTH
  SL --> GO
  SM --> GO
  GO -->|"Ok(report, warnings) or Err"| CAP
  CAP -->|"Save Job"| STORE
  STORE --> DASH
  STORE --> DET
  DET -->|"pure fn, no network"| EMAIL["renderEmail(report)"]
  ENV -.-> RT
  ENV -.-> RS
```

Four trust boundaries, each with a distinct failure mode (`PLAN.md` §4.1, `SECURITY.md` §1.1):

1. **Browser ↔ server.** The browser is hostile input. Route handlers validate every body with Zod
   and cap upload size/MIME (extension *and* MIME checked).
2. **Server ↔ provider.** Keys live only in the server process, read once via `env.ts`, never
   returned in a response, never logged (`httpClient.ts` redacts `Authorization` before any log
   line).
3. **Provider response ↔ app.** Model output is untrusted data until it passes
   `structuredReportSchema` plus the grounding checks — this is the whole point of FR-4.
4. **Transcript ↔ prompt.** The transcript is confined between `<<<TRANSCRIPT` markers, marker
   strings stripped from the input before the call, no tools/retrieval on the call — so a
   successful prompt injection's blast radius is capped at "a wrong report", which schema
   validation and grounding checks then catch.

**Why this runs server-side at all**, given the prototype has no auth and no real persistence: the
two route handlers (`src/app/api/transcribe/route.ts`, `src/app/api/structure/route.ts`) are
written to map **1:1 onto two Supabase Edge Functions** in build week (`PLAN.md` §5.1). Calling
providers from the browser here would make the prep phase describe an architecture nobody had ever
run.

## 3. The adapter/factory pattern (mock ↔ live)

Every provider is one interface with two implementations, and exactly one file decides which one
runs:

```ts
// src/lib/providers/types.ts
export type Result<T> = { ok: true; value: T } | { ok: false; error: PipelineError };

export interface Transcriber {
  transcribe(input:
    | { kind: "fixture"; fixtureId: string }
    | { kind: "audio"; bytes: Uint8Array; mimeType: string; filename: string }
    | { kind: "resume"; jobId: string }
  ): Promise<Result<{ transcript: string; jobId?: string; provider: "mock" | "speechmatics"; ms: number }>>;
}

export interface Structurer {
  structure(input: { transcript: string; fixtureId?: string }
  ): Promise<Result<{ report: StructuredReport; calls: 1 | 2; warnings: Warning[]; ms: number }>>;
}
```

`src/lib/providers/factory.ts` is the **only** place that reads provider mode:

```ts
export function getTranscriber(): Transcriber {
  const env = loadEnv();
  return env.speechmatics.mode === "live" ? speechmaticsTranscriber : mockTranscriber;
}
export function getStructurer(): Structurer {
  const env = loadEnv();
  return env.featherless.mode === "live" ? featherlessStructurer : mockStructurer;
}
```

Mode precedence, enforced by `env.ts` at first import (Zod-validated, fails fast on
`FEATHERLESS_MODE=live` with no key): **per-provider `*_MODE` var wins → `MOCK_MODE` is the default
for any provider that doesn't set one → absent everything, mock.** This satisfies SC-5 ("live mode
is a config flip, not a code change") by construction, not just by convention — there is one file
and two switches, verifiable by reading it.

Failures are values, not exceptions: `Result<T>` unions let the UI render three genuinely distinct
outcomes — transcription error, malformed-output error, validated-with-warnings — which a thrown
error and a single `catch` block would collapse into one (`PLAN.md` §4.2).

## 4. Guardrail chain — order and why

Guardrails run in a specific order because a truncated model response is a *budget* failure, not a
schema failure, and diagnosing it as the latter wastes the single repair attempt on a prompt that
cannot fix it (`PLAN.md` §4.4):

1. **Truncation check** (`finish_reason === "length"`) → retry immediately with a higher
   `max_tokens`, never attempt to parse a JSON fragment.
2. **Extract JSON** — strip fences, take the first balanced `{…}`, never regex-repair contents.
3. **`JSON.parse`.**
4. **Zod `structuredReportSchema`** (`z.strictObject()` throughout — Zod 4's current API, not the
   legacy `.strict()` chain).
5. **Null scan**, then **placeholder scan**.
6. Post-validation, non-blocking: **`dueWindow` auto-correct + warn**, **PII scan + redact + log**,
   **grounding warnings**.

**Retry budget: exactly 2 model calls per structuring request, hard-capped** — one initial call
plus at most one repair (the truncation retry above *is* that repair, not an extra call). A second
failure returns `Err(StructuringError)` with the validator message and raw model text; the UI shows
the malformed-output panel. This cap is enforced in `featherlessStructurer.ts` and is separate from
the per-session cap `MAX_LLM_CALLS_PER_SESSION=25`, which lives in exactly one place —
`httpClient.ts` — so there is one counter, not two that could disagree.

**Timeout budget** (why 35 s / 80 s / 90 s, not the original 45 s): 35 s × 2 calls = 70 s, which
fits inside a 75 s retry-path limit where 45 s × 2 = 90 s would not. The server budget is then 80 s
(70 s of model time + repair-prompt assembly + validation), and the client abort is raised to 90 s
so the repair prompt and the API key both stay off the browser — moving the retry to a second
client call would have kept the 45 s figure but leaked the repair prompt into the browser
(`PLAN.md` §4.4).

## 5. Provider specifics worth knowing

- **Speechmatics is a submit → poll → fetch adapter, not one request** (`PLAN.md` §4.7). Batch
  transcription is async, so an aborted client request leaves a job still running and still
  billable. `/api/transcribe` returns the `jobId` as soon as submission succeeds; on retry the
  client sends `{ kind: "resume", jobId }`, which re-polls the existing job — it never resubmits
  the audio. Mock mode implements the same three-branch interface so this path is tested without a
  key.
- **Featherless has no browser-auth mechanism** (no temporary keys, no published CORS policy) — it
  must be proxied server-side, always. Speechmatics does have a sanctioned browser-auth path
  (short-lived JWTs), which is why the build-week fallback ladder treats the two providers
  asymmetrically (`PLAN.md` §5.2).
- **Schema-in-prompt is primary, not constrained decoding.** `response_format` / `json_schema` are
  undocumented on Featherless as of the last probe, so the model is given the schema and a worked
  example inside the prompt; `response_format` is a scheduled Day-1 A/B, never a dependency.

## 6. Persistence

In-memory store + a `localStorage` mirror, hydrated in a client effect and validated with Zod on
read (a corrupt or wrong-shaped entry is dropped with a warning, never trusted via an unchecked
cast — `src/features/jobs/jobStore.ts`). The store starts genuinely empty; **"Load demo jobs"** and
**"Reset demo data"** are the only two ways it changes, so the empty state stays a reachable,
demonstrable screen instead of dead code. Rejected: a JSON file on disk (violates the no-real-persistence
non-goal and rots the "one command, zero config, deterministic" promise) and a server-side
in-memory `Map` (lost on every dev-server hot reload). See `PLAN.md` §4.5.

## 7. The eval harness — why mutants, not just fixtures

In mock mode, `produced === gold` by construction, so a fixture-only grader would pass trivially
and prove nothing about whether the grader itself can fail anything (`PLAN.md` §7, RK-6). The
harness (`evals/`) is validated against 8 deliberately perturbed reports —
dropped critical finding, severity downgrade, an invented finding, an ungrounded evidence quote, a
`null` in an optional field, an extra key, an unresolvable `relatedFindingIds`, a padded
`unclear[]` — and the grader must fail the correct named gate for each. Only once that's proven
does a mock-mode "all gates pass" mean anything. `evals/baselines/keywordExtractor.ts` is a
genuine, good-faith deterministic extractor (HVAC keyword lexicon, tuned on all four fixtures)
used as the SC-B1 comparison baseline — the fairness rule is that both the LLM structurer and the
baseline see the same fixtures and the same grader, and the eval output states plainly that n=4
supports no general claim; it's an existence proof about these four fixtures, not a benchmark.
Latency reporting follows the same discipline: p50 requires n≥12, p95 is suppressed below n=40
rather than reported with false precision.

## 8. Key architecture decisions (ADRs, summarized)

Full reasoning lives in `PLAN.md`; this is the short version with pointers.

| Decision | Why (one line) | Rejected alternative | `PLAN.md` ref |
|---|---|---|---|
| **ADR-0 — `design/AI-QUALITY.md` is the single authoritative schema** | Three-value severity, required `evidence`, `unclear[]`, and removing `owner`/`dueDate` all remove a place the model can invent ungrounded content | The original `REQUIREMENTS.md` FR-3 sketch (4 severities, free-text owner/date) | §3 |
| **Next.js Route Handlers, not a bare Vite+React client** | Gives a real server boundary for keys with zero extra infra, and rehearses the exact proxy topology build week needs | Vite + React (matches native.builder exactly) — no server boundary, so the highest-value thing to validate goes untested | §6 |
| **Schema-in-prompt over constrained decoding** | `response_format` undocumented on Featherless; a demo days out can't depend on an unverified feature | JSON-schema constrained decoding — strictly better *if* supported; scheduled as a Day-1 A/B, not a dependency | §6 |
| **`Result<T>` unions over thrown errors** | Three distinct UI outcomes must survive the call boundary | try/catch — collapses them into one catch block | §6 |
| **Server-side retry, client abort raised to 90 s** | Keeps the repair prompt and the key off the browser | Splitting the retry into a second client call — leaks the prompt, doubles round trips | §6 |
| **In-memory + localStorage, seeded on demand** | Matches the no-real-persistence non-goal and keeps the demo path deterministic | JSON file / SQLite / Supabase — all break repeatability or violate the non-goal; auto-seeding — makes the empty state unreachable | §4.5, §6 |
| **Supabase Edge Function proxy as the primary build-week secrets design** | Supabase is the one integration native.builder is confirmed to support; Edge Functions solve key exposure *and* CORS in one move | Speechmatics JWT / Featherless direct-from-browser — fallback rungs only, with named preconditions | §5 |

## 9. Build-week mapping

The two route handlers here are intended to be ported near-verbatim into two Supabase Edge
Functions; the system prompt and design tokens are intended to be pasted into native.builder
prompts largely as-is. `hackathon/NATIVE-BUILDER-PLAYBOOK.md` carries the concrete FR-1..FR-7 →
build-step mapping. `SECURITY.md` Frame B treats this prototype's code as the thing that ends up
running at a public URL in front of two metered paid APIs — its findings (per-IP spend guard,
fail-closed CORS, rotation timing) apply to that ported code, not just to this local tool.
