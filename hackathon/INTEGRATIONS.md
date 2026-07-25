# INTEGRATIONS.md — External APIs and Tools

Every external service the native.builder entry touches: what it's for, auth, minimal request/response
shapes, env var names, promo-code activation notes, and cost/credit meters. Read `NATIVE-BUILDER-PLAYBOOK.md`
for the step-by-step build sequence that wires these together; this file is the reference detail.

**Opens with the Day-1 gate, per `PLAN.md` §5.3**, because nothing below is safe to build against until
these are answered:

## 0. The V1–V6 table, the plan-tier pre-condition, and the secrets ladder (summary)

| # | Question | Resolves | Status |
|---|---|---|---|
| Pre-condition | Free plan or $20 Builder plan? | Whether V1–V4 run against an 8/35/7-credit budget with no revert, or a larger budget with revert | ⚠ OPEN — user decision due Aug 2 (`ASSUMPTIONS.md` A-14) |
| V1 | Can native.builder call a Supabase Edge Function? | Whether the primary secrets design (§3 below) is viable at all | ⚠ OPEN — Day 1 |
| V2 | Does Speechmatics batch accept a JWT? Does job cancel/delete exist? | Which credential the `transcribe` function holds; whether abandoned jobs get cancelled or logged | ⚠ OPEN — Day 1 |
| V3 | Do Speechmatics/Featherless allow browser-origin requests? | Whether the proxy is mandatory (expected: yes) | ⚠ OPEN — Day 1 |
| V4 | Can Builder agent generate a working `MediaRecorder`? | Whether audio recording ships or upload-only | ⚠ OPEN — Day 1 |
| V5 | Can the account publish a public URL? | Submission eligibility (C-5) | ⚠ OPEN — Day 1, real branches in `PLAN.md` §5.3 |
| V6 | How are promo codes delivered/redeemed? | Whether live API legs exist for the demo at all | ⚠ OPEN — Day 1 |

**Credit budget (Free-plan path):** 8 credits for V1–V4 verification, 35 for build, 7 slack. **Overrun
trigger:** the moment verification passes 8 credits, either execute the pre-authorized $20 upgrade or stop
verifying and fall to the pre-computed-pipeline fallback (rung 3 below). See `ASSUMPTIONS.md` A-14 and
`NATIVE-BUILDER-PLAYBOOK.md` §0–§1 for the full mechanics.

**Secrets ladder, top to bottom:** (1) Supabase Edge Function proxy holding both provider keys server-side
— primary, and **required to carry a per-IP/session spend guard** (security finding H-1,
`NATIVE-BUILDER-PLAYBOOK.md` §6.0) since the published app is an anonymous, unauthenticated public
endpoint in front of two metered paid accounts — the provider credit ceiling is defense-in-depth, not the
control. (2) Speechmatics temporary JWT if a server-side sliver exists but the full proxy doesn't. (3)
Featherless direct-from-browser — demo-day last resort only, promo-funded key with no payment method on
file, forbidden in combination with GitHub repo-sync, rotated **immediately once its verification window
ends and before the demo video is recorded** (not "after judging" — see §2 below), disclosed in writing
(this file, §2 below). (4) Pre-computed pipeline — the floor; the demo cannot fail because of the secrets
question.

---

## 1. Speechmatics — speech-to-text

**What it's for:** transcribing the technician's dictated site note (audio in, transcript text out).

### Auth

- **Live mode, standard:** a long-lived API key, held **only** inside the `transcribe` Edge Function,
  never in the browser bundle.
- **Live mode, JWT variant (pending V2):** short-lived JWT temporary keys minted server-side from the
  long-lived key (`ttl` 60–3600s), officially documented for the realtime WebSocket path. Whether **batch**
  `/v2/jobs` accepts one is the open question V2 answers. If yes, the Edge Function mints a JWT per request
  instead of holding the long-lived key in every call — a smaller blast radius if the function itself is
  ever compromised, though the key still never reaches the browser either way.
- **Scope:** read/inference for batch transcription only — no account-admin or billing scope needed
  (`ASSUMPTIONS.md` A-6).

### Endpoints (batch API — submit → poll → fetch, not one request)

| Step | Method + path | Notes |
|---|---|---|
| Submit | `POST /v2/jobs` | Multipart: `data_file` (the audio) + a JSON `config` part. Returns a `jobId` immediately, before transcription completes |
| Poll | `GET /v2/jobs/{id}` | Poll with capped exponential backoff: 1s → 2s → 4s → 8s, ceiling 8s, overall ceiling 110s. Rate limit: 10 jobs/s |
| Fetch | `GET /v2/jobs/{id}/transcript?format=…` | Called once the poll reports the job done |
| Cancel/delete | `DELETE /v2/jobs/{id}` | **Existence not yet confirmed — this is V2.** If it doesn't exist, log the abandoned job id (`speechmatics.job.abandoned`) instead of cancelling, so the transcript can still be retrieved later rather than re-paid for |

### The resume-not-resubmit rule (`PLAN.md` §4.7)

An aborted client request (network drop, user navigating away mid-poll) leaves the Speechmatics job
**still running and still billable**. Never resubmit the audio on retry. Instead:

1. `/api`/Edge Function submission returns the `jobId` as soon as submission succeeds.
2. The app holds that `jobId` in state.
3. On timeout/abort/error, `[Retry]` sends `{ kind: "resume", jobId }`, which re-polls the **existing**
   job via `GET /v2/jobs/{id}` — it never issues a second `POST /v2/jobs` for the same audio.
4. If the user instead picks "Choose different file," the abandoned job is explicitly cancelled via
   `DELETE /v2/jobs/{id}` if V2 confirms it exists; otherwise it's left to finish and logged.

### Minimal TypeScript example (inside the Edge Function, never in browser code)

```ts
// Submit
const form = new FormData();
form.append("data_file", audioBlob, filename);
form.append("config", JSON.stringify({ type: "transcription", transcription_config: { language: "en" } }));

const submitRes = await fetch("https://asr.api.speechmatics.com/v2/jobs", {
  method: "POST",
  headers: { Authorization: `Bearer ${Deno.env.get("SPEECHMATICS_API_KEY")}` },
  body: form,
});
const { id: jobId } = await submitRes.json();

// Poll (capped backoff, pseudo-loop)
let delayMs = 1000;
let status = "running";
while (status === "running") {
  await new Promise((r) => setTimeout(r, delayMs));
  const pollRes = await fetch(`https://asr.api.speechmatics.com/v2/jobs/${jobId}`, {
    headers: { Authorization: `Bearer ${Deno.env.get("SPEECHMATICS_API_KEY")}` },
  });
  const job = await pollRes.json();
  status = job.job.status;
  delayMs = Math.min(delayMs * 2, 8000);
}

// Fetch transcript
const transcriptRes = await fetch(
  `https://asr.api.speechmatics.com/v2/jobs/${jobId}/transcript?format=txt`,
  { headers: { Authorization: `Bearer ${Deno.env.get("SPEECHMATICS_API_KEY")}` } },
);
const transcript = await transcriptRes.text();
```

### Env vars (matching `PLAN.md` §4.6)

```bash
SPEECHMATICS_MODE=                 # mock | live
SPEECHMATICS_API_KEY=              # live only — Edge Function secret, never NEXT_PUBLIC_/client-exposed
SPEECHMATICS_API_URL=https://asr.api.speechmatics.com/v2
```

### Promo-code activation

- **$50 credit, TBA.** ⚠ OPEN — redemption mechanism unconfirmed as of this writing. Assumed (per
  `DEPLOYMENT-CONTEXT.md` §3) to be redeemed directly on Speechmatics' own signup/billing portal, **not**
  inside native.builder — native.builder's own BYOK feature is scoped to LLM chat providers
  (OpenRouter/AI-ML-API/Fireworks), not Speechmatics. Confirmed at **V6**: watch the lablab.ai event page
  and both Discords.
- Once redeemed: generate an API key from the Speechmatics account, set it as a Supabase secret, never
  commit it, never put it in a `NEXT_PUBLIC_*`-equivalent client env var.

### Cost / credit meter

- $50 total credit. No per-call pricing figure surfaced in prep-phase docs beyond "batch transcription
  rate limit 10 jobs/s" — treat the real exposure as **testing-loop volume**, not per-call cost: don't
  re-transcribe the same clip on every UI tweak; cache transcripts or use mock mode for UI-only iteration,
  reserving live calls for scripted integration checkpoints (`DEPLOYMENT-CONTEXT.md` §3).

---

## 2. Featherless — open-model inference (structuring)

**What it's for:** converting the raw transcript into the validated typed report (summary, findings,
action items, materials, unclear list).

### Auth

- **Bearer token**, OpenAI-compatible. **No browser-auth mechanism exists for this provider** — no
  temporary-key story, no published CORS allowance (`PLAN.md` P6). This is the asymmetry with Speechmatics
  that makes the Edge Function proxy the primary design rather than an optional nicety: **Featherless must
  be proxied, full stop.**
- **Scope:** inference-only, chat/completions endpoint — no fine-tuning or admin scope needed
  (`ASSUMPTIONS.md` A-7).
- **If §6.3 rung 2 of the playbook is ever used** (direct-from-browser, demo-day last resort), the
  following are all load-bearing preconditions, not optional caveats (security finding H-3):
  - **Verify no payment method is attached to the Featherless account, and set a hard spend cap plus a
    usage alert, before generating the key.** "Funded solely by the $25 promo credit" is a real spending
    ceiling **only** if there is no card on file — with one attached, a harvested key has no ceiling at
    all.
  - Scoped to inference only (A-7).
  - **Forbidden in combination with GitHub repo-sync.** If native.builder's GitHub repo-sync integration
    is ever enabled for this project (e.g. because `PLAN.md` §5.3 V5 branch (c) fires and organizers
    approve hosting elsewhere), rung 2 must not be in use — and if it already was, rotate the key
    **before** any sync runs. A browser-exposed key committed into a synced git repository is a permanent
    leak: automated secret-harvesting scanners find committed keys within minutes, and rotation after the
    fact does not undo the exposure window that already happened in public git history.
  - **Rotation timing (resolved — stated identically in `PLAN.md` §5.2 and
    `NATIVE-BUILDER-PLAYBOOK.md` §6.3/§9):** rotate the exposed key **immediately once its
    verification/testing window ends — before the demo video is recorded**, never "after judging." This
    bounds real exposure to the minimum time needed to confirm the leg works; the demo video and the
    judged public URL then run against the pre-computed/fixture path (`PLAN.md` §5.2 rung 3) for the
    Featherless leg, which is honest and still demonstrates the full workflow. Separately, rotate
    **every** key issued for the hackathon — exposed or not — again after judging concludes, as final
    hygiene.
  - Disclosed here in writing, as required: *if this fallback was used, the Featherless key was exposed
    in the published app's client bundle for a bounded window ending before the demo was recorded — not
    for the duration of judging. This is a documented, accepted, last-resort trade-off — never the
    production design.*

### Endpoint

`POST https://api.featherless.ai/v1/chat/completions` — OpenAI-compatible chat completions.

### Model

`meta-llama/Llama-3.3-70B-Instruct` (default) — 32k context, $0.65/$0.75 per 1M input/output tokens,
strong instruction-following at ~$0.0015/report. **Not the 8B variant** — will not reliably hold this
schema. Cheaper/faster fallback: `Qwen/Qwen3-32B` ($0.102/$0.493 per 1M, native tool-calling family) — the
pre-agreed escape hatch, switchable by one env var, triggered if Gate A checks fail or if the Day-1
latency baseline shows a single call over 30 seconds (`PLAN.md` §4.4 escalation rule, RK-9).

### `response_format` — not documented, not a dependency

`response_format` / `json_schema` do not appear in Featherless's documented `/v1/chat/completions`
parameters (`PLAN.md` P2). **Schema-in-prompt is the primary strategy.** Run the A/B experiment described
in `AI-QUALITY.md` §2.4 once a key exists (~15 calls, <$0.05) and adopt `response_format` only if it
strictly dominates on first-pass schema-valid rate and latency. Do not build the demo assuming it works.

### Seed for reproducibility

`seed: 7`, `temperature: 0`, `top_p: 1` on every call — makes eval runs comparable across model swaps
and prompt tweaks (`AI-QUALITY.md` §2.1).

### Minimal TypeScript example

```ts
const res = await fetch("https://api.featherless.ai/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${Deno.env.get("FEATHERLESS_API_KEY")}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "meta-llama/Llama-3.3-70B-Instruct",
    messages: [
      { role: "system", content: SYSTEM_PROMPT }, // NATIVE-BUILDER-PLAYBOOK.md §7, quoted verbatim
      { role: "user", content: `Structure the following transcript...\n\n<<<TRANSCRIPT\n${transcript}\nTRANSCRIPT>>>\n\nReturn only the JSON object.` },
    ],
    temperature: 0,
    top_p: 1,
    seed: 7,
    max_tokens: 1200,
  }),
});
const completion = await res.json();
const raw = completion.choices[0].message.content;
// finish_reason === "length" → truncated, retry with max_tokens: 1800 BEFORE attempting JSON.parse
```

### Env vars (matching `PLAN.md` §4.6)

```bash
FEATHERLESS_MODE=                    # mock | live
FEATHERLESS_API_KEY=                 # live only — Edge Function secret, never client-exposed
FEATHERLESS_API_URL=https://api.featherless.ai/v1
FEATHERLESS_MODEL=meta-llama/Llama-3.3-70B-Instruct   # NOT the 8B; fallback is Qwen/Qwen3-32B
MAX_LLM_CALLS_PER_SESSION=25         # spend guard, ≤2 calls per structuring request
```

### Promo-code activation

- **$25 credit, TBA.** ⚠ OPEN — same status as Speechmatics: assumed to be redeemed on Featherless's own
  account/billing page, not inside native.builder. Confirmed at **V6**.
- Native.builder's own BYOK integration (Settings → Integrations) is scoped to the Builder's **own** chat
  agent model (OpenRouter, AI/ML API, Fireworks) — this is a separate mechanism from the app's Featherless
  integration and does not list Featherless as a connectable provider. Do not confuse the two.

### Cost / credit meter

- Billing model: "Feather Per-Request" — prepaid credits, `input_tokens × input_price + output_tokens ×
  output_price`, only successful requests charged, credits do not expire.
- ~$0.0015 per structuring call on the 70B model (~$0.0005 on Qwen3-32B). A full 4-fixture × 3-run eval
  suite costs ~$0.02. **The $25 credit is roughly 16,000 structuring calls** — cost is not the real
  exposure; a runaway loop (e.g., retry-on-every-keystroke) is. The `MAX_LLM_CALLS_PER_SESSION` guard and
  the hard 2-call-per-request cap exist specifically for that failure mode.
- `POST /v1/tokenize` exists — measure real prompt size with it rather than estimating, if precision
  matters during Day-1 baselining.

---

## 3. Supabase — Edge Functions (the secrets/CORS proxy layer)

**What it's for:** the server-side surface that native.builder's client-only Vite+React output doesn't
otherwise have — holds both provider keys, proxies both calls, sets its own CORS headers.

### Auth / key model

- `sb_publishable_…` — safe in the browser, the only Supabase key the app's client code ever holds.
- `sb_secret_…` — server-side only, used to call Supabase's own management APIs if needed; **not** the
  same thing as the provider keys, which are separate secrets set via `supabase secrets set` and read
  inside the function via `Deno.env.get(...)`.
- Legacy `anon`/`service_role` keys are deprecated end-2026 in favor of the `sb_publishable_`/`sb_secret_`
  pair (`PLAN.md` P9) — use the new key names from the start.

### CORS

Edge Functions set their own CORS response headers — this is what solves the CORS half of the problem
alongside the key-exposure half. **Ordering matters: set the `APP_ORIGIN` secret *before* the function's
first deploy**, not after — do not deploy first and configure CORS later, since the gap between those two
steps is exactly the window where a fallback to `*` would otherwise sit. Set
`Access-Control-Allow-Origin` to the published app's origin (`<project>.nativelyai.app`), never `*`, and
make the function **fail closed** (return an error) if the secret is unset, rather than falling open.

**CORS restricts browsers, not arbitrary callers, and it is not authentication.** A correctly configured
`Access-Control-Allow-Origin` stops a web page hosted on a different origin from calling this function
from inside a user's browser. It does nothing to stop `curl`, a script, or any other non-browser HTTP
client, which ignores CORS entirely — the function is still a public, anonymous endpoint to anything that
can make an HTTP request. **The per-IP/session spend guard (security finding H-1,
`NATIVE-BUILDER-PLAYBOOK.md` §6.0) is the actual abuse control here; CORS is not a substitute for it.**

### Minimal example — deploying and calling a function

```ts
// supabase/functions/transcribe/index.ts
//
// Ordering: run `supabase secrets set APP_ORIGIN=https://<project>.nativelyai.app` BEFORE the first
// `supabase functions deploy transcribe`. Deploying with APP_ORIGIN unset must fail closed below —
// never fall back to "*".
Deno.serve(async (req) => {
  const appOrigin = Deno.env.get("APP_ORIGIN");
  if (!appOrigin) {
    // Fail CLOSED. An unset APP_ORIGIN must never default to "*" — that would let any origin
    // (including a scraped copy of this bundle hosted elsewhere) call this function using the
    // public sb_publishable_ key that ships in every client build.
    return new Response("APP_ORIGIN not configured", { status: 500 });
  }
  const corsHeaders = {
    "Access-Control-Allow-Origin": appOrigin,
    "Access-Control-Allow-Headers": "authorization, content-type",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Spend guard — REQUIRED (security finding H-1). See NATIVE-BUILDER-PLAYBOOK.md §6.0. CORS
  // above restricts which browser pages may call this function; it does not restrict a script or
  // curl, which ignores CORS entirely. This per-IP/session budget check is the actual control
  // against abuse of this anonymous public endpoint, not the CORS header.
  const rateLimited = await checkAndIncrementCallBudget(req);
  if (rateLimited) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
      status: 429,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const body = await req.json();
  // ...call Speechmatics using SPEECHMATICS_API_KEY from Deno.env, per §1 above...

  return new Response(JSON.stringify({ transcript, jobId }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
```

```bash
# CLI, once during setup — ORDER MATTERS: set APP_ORIGIN before the first deploy of either
# function, so the fail-closed CORS check above never has a window where it falls open.
supabase secrets set SPEECHMATICS_API_KEY=<value>
supabase secrets set FEATHERLESS_API_KEY=<value>
supabase secrets set APP_ORIGIN=https://<project>.nativelyai.app
supabase functions deploy transcribe
supabase functions deploy structure
```

```ts
// Browser call, from the native.builder app — holds only sb_publishable_, never a provider key
const res = await fetch(`${SUPABASE_URL}/functions/v1/transcribe`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ kind: "fixture", fixtureId: "hvac-001-rtu-critical" }),
});
```

### Env vars

```bash
# Browser-side (native.builder app env, safe to expose)
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=       # sb_publishable_...

# Edge Function secrets (server-side only, set via `supabase secrets set`, never in the app bundle)
SPEECHMATICS_API_KEY=
FEATHERLESS_API_KEY=
APP_ORIGIN=                          # set BEFORE first deploy; functions fail closed (500) if unset,
                                      # never fall back to "*" — see the CORS section above (H-2)
```

### Promo-code / activation notes

Supabase is not a hackathon partner-credit provider in this brief — it's free-tier infrastructure used as
the proxy layer. No promo code applies. Confirm a Supabase account exists and can create a project as part
of the Day-1 credential preflight (do **not** create the entry's project speculatively before V1 confirms
the Edge Function path works at all).

### Cost / credit meter

Supabase free tier is expected sufficient for two lightweight Edge Functions and a single project — no
spend anticipated. If usage exceeds free-tier limits mid-window, that is an unplanned cost requiring
explicit user approval per C-4, and should be flagged immediately rather than absorbed silently.

---

## 4. native.builder itself

**What it's for:** the platform the entry is built and published on. Not a data/API integration in the
same sense as the three above, but its constraints shape everything: Vite+React client-only output,
credit-metered chat/generation, and a confirmed publish mechanism.

- **Credits:** Free plan = 50 one-time credits, 1 project, 80 msgs/hr, 400/day, no monthly renewal, no
  version revert. Builder plan ($20/mo) = 100 credits/mo, multiple projects, version revert, custom
  domain, no branding. Publishing itself never consumes credits — only chat/generation turns do
  (`DEPLOYMENT-CONTEXT.md` §2.8).
- **Integrations panel** (Settings → Integrations, per the community tutorial): Supabase, AI/ML API,
  OpenRouter (BYOK for the Builder's own agent model), GitHub (repo sync). No generic "store an arbitrary
  third-party secret" integration is documented — hence the Supabase Edge Function detour for Speechmatics
  and Featherless.
- **GitHub repo-sync** — the confirmed mechanism if V5 branch (c) applies (organizers approve hosting the
  generated code elsewhere because native.builder itself can't publish).

---

## 5. Summary table — everything at a glance

| Provider | Called from | Auth held where | CORS | Live-mode env var | Mock-mode fallback |
|---|---|---|---|---|---|
| Speechmatics | `transcribe` Edge Function | Server (Edge Function secret) | Function sets its own | `SPEECHMATICS_MODE=live` + `SPEECHMATICS_API_KEY` | Bundled fixture transcripts, zero network |
| Featherless | `structure` Edge Function | Server (Edge Function secret) | Function sets its own | `FEATHERLESS_MODE=live` + `FEATHERLESS_API_KEY` | Bundled gold reports, byte-identical, zero network |
| Supabase | Browser → Edge Function | Publishable key (browser), secret (function) | Function-controlled | `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` | N/A — this *is* the proxy layer |
| native.builder | Build-time only | N/A | N/A | N/A | N/A |
