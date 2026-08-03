# Full-app review — 2026-07-26 (branch agency/full-review)

Reviewers: robustness-reviewer (verdict REWORK), react-reviewer (clean; 1 HIGH). Baseline at review time: gate green, 233 unit / 10 e2e. Status column updated as fixes land.

## HIGH (blocking)

| ID | Finding | Location | Status |
|----|---------|----------|--------|
| RH-1 | `postJson` has no failure path — a rejected fetch or non-JSON body propagates uncaught; state sticks in `transcribing`, all controls stay disabled (spinner forever, reload-only recovery). | `src/features/capture/useCapturePipeline.ts:103-115`, callers in `CaptureScreen.tsx` | OPEN |
| RH-2 | Server error messages captured then never rendered; guardrail 400s (`transcript_too_long` etc.) display as wrong "validation error" copy with a Retry that can never succeed. Carry `error.code`, render `errorMessage`, suppress Retry for non-retryable codes. | `useCapturePipeline.ts:59,65`, `CaptureScreen.tsx:133-176` | OPEN |
| RH-3 | `httpRequest` retries non-idempotent POSTs (Speechmatics job submit, Featherless completion) on 429/5xx → duplicate billed jobs, defeats resume-not-resubmit; `Retry-After` uncapped (3600s → route sleeps an hour). | `src/lib/providers/httpClient.ts:102-111,68-73`, both adapters' submit calls | OPEN |
| RH-4 | I-7 counter is per-process, shared across all users/tabs, never resets → absorbing `server_budget_exceeded` state until server restart, surfaced under RH-2's wrong copy. Rename honestly, add reset affordance/log event, non-retryable UI copy. | `httpClient.ts:23,39-47` | OPEN |
| RH-5 | No client-side size/type guard: browser base64-encodes the whole file (400MB wav → ~2GB in-tab OOM) before the server's 25MB cap applies. Share `MAX_UPLOAD_BYTES`/allowlist with the client; reject on `file.size` pre-read. | `useCapturePipeline.ts:86-95,139`, `UploadDropzone.tsx:22-23` | OPEN |
| XH-1 | Heading skip h1→h3 on Job Detail: `ReportView`'s fixed `<h3>`s nest under `<h1>` with no `<h2>` (composed correctly in CaptureScreen, incorrectly in JobDetailScreen). Make heading level a prop or add an intervening `<h2>`. | `JobDetailScreen.tsx:60`, `ReportView.tsx:56-104`, `UnclearPanel.tsx:10` | OPEN |

## MEDIUM

| ID | Finding | Location | Status |
|----|---------|----------|--------|
| RM-1 | `persist()` throw (Safari private mode) uncaught → "saved" job silently disappears after success toast. | `jobStore.ts:26-29,97-101` | OPEN |
| RM-2 | No cross-tab sync; whole-array last-writer-wins overwrite loses jobs across two tabs. | `jobStore.ts:28,98` | OPEN |
| RM-3 | Load demo jobs / Reset destroy user-captured jobs without confirmation. | `jobStore.ts:85-95`, `DashboardScreen.tsx:22-23` | OPEN |
| RM-4 | Clipboard toast reports success unconditionally (insecure context → clipboard undefined, toast lies); `copied` never resets. | `EmailDraftPanel.tsx:61-70` | OPEN |
| RM-5 | Double-submit unguarded on Save + both Retry buttons (dup jobs; in live mode, double-billed calls). | `CaptureScreen.tsx:142,162,204` | OPEN |
| RM-6 | No abort on unmount, no in-flight persistence — refresh mid-structuring loses a paid transcription. Minimum: abort on unmount; consider sessionStorage stash of `{jobId, transcript}`. | `useCapturePipeline.ts` | OPEN |
| RM-7 | 80s budget race timer never cleared (pattern copied to serverless keeps event loop alive). | `featherlessStructurer.ts:87-89,207-219` | OPEN |
| RM-8 | Fixture inference duplicated client/mock (drift risk); mock structurer's fixture path skips `applyPostValidationChecks` → live-transcribe+mock-structure shows gold findings ungrounded in the real transcript with zero warnings. | `useCapturePipeline.ts:74-83`, `mockTranscriber.ts:16-27`, `mockStructurer.ts:56-58` | OPEN |
| RM-9 | Env validation documented fail-fast-at-import but actually lazy per-request; live-mode misconfig surfaces mid-demo as generic outage copy. Validate at startup; distinguish config error from outage. | `env.ts:5-6`, `factory.ts:23,28` | OPEN |
| RM-10 | Upstream response envelopes untrusted-but-unvalidated (`parsed.id`, `choices[0]...`) → TypeError relabeled "temporarily unavailable". Add small Zod schemas per upstream response. | `speechmaticsTranscriber.ts:63-84`, `featherlessStructurer.ts:81-84` | OPEN |
| RM-11 | `cancelJob` never called in production (abandoned jobs billed to completion); poll loop can overrun `POLL_CEILING_MS` (deadline checked only at loop top). | `speechmaticsTranscriber.ts:72,112-128` | OPEN |
| RM-12 | Gates A7/B7 pass vacuously on zero records (every other gate guards `records.length > 0`). | `evals/gates.ts:113-121,206-224` | OPEN |
| RM-13 | Forbidden-keyword gate scans findings only — contamination via actionItems/materials/unclear passes A3. Extend the haystack. | `evals/grade.ts:109-113` | OPEN |
| RM-14 | Latency stats accept non-finite `ms` (undefined propagates into p50 output); corrupt results file silently dropped. Filter `Number.isFinite`, warn on unusable files. | `evals/latency.ts:42,76-83` | OPEN |

## LOW

| ID | Finding | Location | Status |
|----|---------|----------|--------|
| RL-1 | "Job not found." flashes pre-hydration on direct link/refresh — distinguish loading from not-found. | `JobDetailScreen.tsx:37-44` | OPEN |
| RL-2 | `choice.finish_reason` read off possibly-undefined `choices[0]` (one-line guard; subsumed by RM-10). | `featherlessStructurer.ts:83` | OPEN |
| XL-1 | Email panel backdrop close button unreachable via Tab (redundant affordance; Esc + ✕ both work). Add `tabIndex={-1}` to make exclusion explicit. | `EmailDraftPanel.tsx:74-79` | OPEN |

## Solid areas (no action)

Guardrail pipeline (iterated marker strip, O-4/O-3 order, redaction, balanced-brace extractJson), `schema.ts` strict contract, `dueWindow.ts` (zero clock/timezone dependency), API route malformed-input handling, `hydrateFromStorage` validation, grader zero-denominator guards, hook deps/cleanup discipline, server/client boundaries, no XSS sinks, stable list keys.
