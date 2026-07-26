# SKILL-UPDATES — proposals from the Voice-to-Ops engagement

**Status: PROPOSALS ONLY. Nothing here has been applied anywhere.**
No skill file, agent file, prompt, or configuration was modified by this retrospective. Each item below
requires the user's **explicit, per-item approval** before it is applied.

- **Source of truth for every target below:** `plugins/ai-project-agency/skills/<name>/SKILL.md` and
  `plugins/ai-project-agency/agents/<name>.md` in the `ai-agency` marketplace repo
  (installed copy read at `~/.claude/plugins/marketplaces/ai-agency/`). No proposal targets a generated
  port under `cursor/**` or `claude-ai/**` — those are rebuilt by `scripts/build-ports.mjs`.
- **Promotion path if approved:** branch `skill-updates/voice-to-ops-20260726` → PR against the
  branch-protected `main`. Same PR bumps `version` (1.1.0 → **1.2.0**, additive-only), adds a
  `CHANGELOG.md` entry, and regenerates ports with `node scripts/build-ports.mjs`. Never a direct merge;
  merging is a human admin decision.
- **Every proposal is additive and only tightens.** None lowers a rubric threshold, relaxes the SOLID
  gate, shortens iteration discipline, or weakens a security / secrets / money / deploy / web3 guardrail.
- Evidence for each item is in `POSTMORTEM.md` §4–§6.

**How these relate.** Proposals 1–4 and 9 are one coherent chain for the same root cause (a *rule*, an
*owner*, a *detector*, and a *score*), not near-duplicates — each is minimal and lands in a different
file. If only a subset is approved, **1 + 3 is the minimum viable pair**; the rest degrade gracefully.

---

## 1. `agency-orchestration` — add a doc-truth sweep to the build loop

**Target:** `plugins/ai-project-agency/skills/agency-orchestration/SKILL.md`
**Verdict: ACCEPT** (candidate (a), accepted as proposed, with the ownership rule made explicit)
**Type:** additive — one new sentence in Workflow step 3, one new `###` subsection under
`## Engineering standards`.

**Change 1 — in `## Workflow`, step 3 ("Build & verify loop — until solid"), append to the sentence
"On FIX, route each defect to the right role and repeat.":**

```
On FIX, route each defect to the right role and repeat — and the role that fixes a defect
also updates, in the same pass, every document that asserted the old state (the finding's
ledger row, the README, the checklist that described the workaround).
```

**Change 2 — new subsection immediately after `### The gate is run, not claimed`:**

```markdown
### Doc-truth sweep (mandatory for any role that fixes a finding or lands a milestone)

A document is an assertion with a truth-value that expires. Whoever changes the thing a document
describes owns the document's truth in **the same pass**, not in a later docs phase:

- Fixing a finding includes updating its **ledger row** (`SECURITY.md` status, the plan defect list,
  the acceptance row) to Fixed **with the evidence that proves it**. A finding fixed in code but
  still Open in the ledger is itself a defect — and it is the ledger the next reviewer trusts.
- Landing a milestone includes sweeping every document that describes the previous state
  (`README.md` status sections, quickstarts, "not implemented yet" notes, capability tables).
- If a fix invalidates a documented **procedure** (a scan command, a workaround, a caveat), rewrite
  the procedure; do not leave the old one standing beside the new one.
- Never resolve a documentation defect by teaching the operator to tolerate a tool's output
  ("expected false positives", "ignore these warnings"). Documented tolerance for noise disables a
  control more thoroughly than deleting it. Fix the tool, or state that any finding is real.
```

**Why / evidence.** 100% of `solution-verifier` round-1 defects (81/100) were documentation asserting a
stale state, with zero code defects: `prototype/README.md` still said the mock pipeline, screen set, eval
harness and live adapters "are not implemented yet" after M2–M5 had shipped; `SECURITY.md`'s remediation
ledger was never updated after every High and Medium had actually been fixed; and
`hackathon/SUBMISSION-CHECKLIST.md` instructed the operator to treat "hundreds of expected false
positives" from the secret scanner as noise. Root cause (`POSTMORTEM.md` §5.1): no role owns a document
*after* the change that invalidates it — `builder` owns code, `security-auditor` is read-only by design,
`doc-writer` runs once at step 5.

---

## 2. `security-auditor` — own the ledger's truth on re-engagement

**Target:** `plugins/ai-project-agency/agents/security-auditor.md`
**Verdict: ACCEPT** (found by this retrospective; the complement to proposal 1)
**Type:** additive — one bullet in the `Do:` list.

```markdown
- **When re-engaged after a fix wave, re-verify rather than re-read.** For each finding, re-run the
  original repro (or the scan/command that produced it) against the current tree and update its
  **Status** to Fixed only on that evidence, naming the commit and the check you ran. Findings whose
  remediation was applied by another role are exactly the ones whose ledger rows go stale — a report
  that says Open where the code says Fixed (or the reverse) is worse than no report.
```

**Why / evidence.** The prompt correctly makes the auditor read-only ("Use only read and analysis tools
plus non-destructive scan commands"), and this project's `SECURITY.md` §0 records "Changes made by this
audit: none directly … every remediation was specified as a concrete patch and then applied by the
builder in four follow-up commits". That is the right division of labour and it left the ledger
un-owned until the verifier caught it. The eventual practice was excellent (M-1's repro re-executed, the
scanner re-run from the repo root, each row marked "Re-verified") — this proposal makes that practice
the instruction rather than a happy accident.

---

## 3. `solution-verifier` — verify documentation claims by execution

**Target:** `plugins/ai-project-agency/agents/solution-verifier.md`
**Verdict: REFINE-AND-ACCEPT** (candidate (c))
**Reasoning for the refinement:** "verifiers execute rather than read" is **already** in both the agent
prompt ("**run** the project to gather evidence", "Gather evidence (don't just read — execute)") and the
rubric ("Score each criterion 1–5 from **evidence you actually ran**"). Restating it would be the
near-duplicate bloat the `postmortem` skill warns against. The actual gap is narrower and is not covered
anywhere: those instructions are understood to mean *execute the code*, and no instruction says the
**documentation's assertions** are themselves claims to be executed. So the addition is scoped to that.

**Type:** additive — one new bullet in the "Gather evidence (don't just read — execute)" list, and one
clause in output item 1.

**Change 1 — new bullet after "Confirm Critical/High security findings in `SECURITY.md` are fixed":**

```markdown
- **Documentation truth check — treat prose as claims, not context.** Sample the assertions in
  `README.md`, the quickstart, any operator checklist, and the `SECURITY.md` status column, and
  verify each against reality: run the commands as written (from the directory the doc names, in a
  clean environment), check that "implemented"/"not implemented" statements match the tree, and
  check that stated counts, versions, and paths still hold. A stale sentence reads perfectly — only
  executing it distinguishes it from a true one. Report each mismatch as a numbered defect.
```

**Change 2 — append to output item 1 ("An evidence summary…"):**

```
… and a documentation-truth line: which documented claims you executed and which failed.
```

**Why / evidence.** Verifier round 1 scored FIX 81/100 on a codebase with no code defects; every defect
was a document whose claims nobody had run. Round 2 reached SOLID 98/100 specifically because claims were
executed — `env -i npm run demo` under an empty environment, the secret scanner re-run from the repo
root, the M-1 injection repro re-executed. The bullet encodes what round 2 did.

---

## 4. `plan-rubric` — the authority document is in its own precedence sweep

**Target:** `plugins/ai-project-agency/skills/plan-rubric/SKILL.md`
**Verdict: ACCEPT** (candidate (b), accepted; placed in the rubric rather than the orchestration skill so
`plan-critic` scores it, which is where the miss was found)
**Type:** additive — one bullet in `## Criterion guidance`.

```markdown
- **Single-authority claims are checked at the authority.** When the plan names one document as the
  authoritative source for a contract (schema, API, tokens, config), Completeness "5" requires that
  the change was swept into **every** location that restates it *and into the authority document
  itself* — sweeps are usually defined as "documents that reference the authority", a set that
  structurally excludes its own centre. Score down when the authority still carries resolved action
  items, specs for deleted features, or superseded values that a builder could implement against.
  A superseded number left standing in the authority is worse than one left standing in a copy.
```

**Why / evidence.** Plan round 3, defect 3: `design/AI-QUALITY.md` was named by ADR-0 as *the*
authoritative schema and was the one document never swept. It still carried an open action ("update
REQUIREMENTS.md FR-3 to match, or explicitly reject") decided two rounds earlier, an `EMAIL_POLISH=true`
spec for a feature deleted from the prototype, unticked handover items already done, and a superseded
"45 s client timeout" that a builder could have implemented against — while §4.4 had moved to 35/80/90 s.
The project itself recorded the lesson in `PLAN.md` RK-8 ("**The sweep includes the doc the contract
lives in** — that was the miss"); this proposal generalizes it so the next plan-critic catches it in
round 1 rather than round 3.

---

## 5. `agency-orchestration` — parallel spec authoring gets the same discipline as parallel builders

**Target:** `plugins/ai-project-agency/skills/agency-orchestration/SKILL.md`
**Verdict: ACCEPT** (found by this retrospective)
**Type:** additive — a new short block immediately after `### Parallel builders (optional, when
milestones are independent)`, deliberately mirroring its structure.

```markdown
### Parallel spec authoring (plan phase)
The same rules that keep parallel builders from colliding keep parallel *specs* from contradicting.
Before dispatching two or more documents to be written at once (requirements + UX spec + quality
contract):
- **Name the authority per contract, up front.** One document owns each shared contract (schema,
  tokens, endpoints); the others quote it and say so. Record the decision as an ADR.
- **Sweep after every contract change, including the authority itself.** Keep a table of every
  location that restates the contract and edit all of them — plus the authority — in the same
  revision. The losing option is *edited out* of the other document, not left beside the winner for
  a reader to reconcile.
- **Derive, never re-type, shared numbers.** Counts, enums, and sample data quoted in a second
  document are read out of the first (or out of the fixtures), never restated from memory.
Run this sweep **before** handing the plan to `plan-critic`, not in response to its defects.
```

**Why / evidence.** `design/UX-SPEC.md` and `design/AI-QUALITY.md` were authored in parallel at
`8cd5c59`; the plan drafted at `cf3a6e9` then changed the contract (ADR-0), and round 1 came back at
**74/100 with 20 defects largely of this class**. Closing them took ADR-0's knock-on list to ten applied
edits across twelve reconciled locations in five documents, and consumed two of the three plan rounds.
The existing parallel-builders block proves the pattern works — it delivered **zero collisions across
five parallel build waves in this same project**; specs simply never got the equivalent rules.

---

## 6. `doc-writer` — staleness-resistant wording, plus a `## Gotchas` section

**Target:** `plugins/ai-project-agency/agents/doc-writer.md`
**Verdict: REFINE-AND-ACCEPT** (candidate (d))
**Reasoning for the refinement:** "patterns not integers" as a blanket rule would suppress the *good*
numbers too — this project's coverage percentages, 233-test count and eval gate results are load-bearing
evidence that belongs in the docs. The distinction that actually matters is **incidental** counts used as
identity checks (which drift and are never load-bearing) versus **measured** metrics (which are
load-bearing and must be dated and reproducible). The proposal encodes that distinction rather than a
blanket ban.

**Type:** additive — one bullet in the body, plus a new `## Gotchas` section (the file currently has
none; created here per the Gotchas convention — encountered failures only).

**Change 1 — new bullet after "Verify before you document":**

```markdown
- **Write claims that stay true.** Prefer a pattern or a reproducing command over a snapshot value
  for anything incidental: "across all tracked files" not "across 133 files"; "see `git log
  --oneline`" not "12 commits"; "the enforced threshold in `pyproject.toml`" not a re-typed number.
  When a **measured** figure is genuinely load-bearing (coverage, benchmark, test count, eval
  score), keep it — but date it ("verified as of <date>"), name the exact command that reproduces
  it, and cite the one canonical report it came from. A number that no reader can regenerate is a
  claim with an expiry date nobody can see.
```

**Change 2 — new section at the end of the file:**

```markdown
## Gotchas

- **Fixing a stale claim by writing today's number schedules the next defect.** Voice-to-Ops
  (2026-07-25/26): a verifier defect about a misleading secret-scan procedure was fixed by writing
  `OK — 0 failing findings across 133 files`; a later pass had to fix it *again* to "across all
  tracked files … the file count grows with the repo; what matters is the 0". The repo reached 142
  tracked files within a day. The same failure mode then survived into `ACCEPTANCE.md` ("12
  commits" against a repo with 16) — i.e. it recurred **in the honesty anchor itself, after two
  verifier rounds specifically about documentation truth**. Ask of every number: what changes it,
  and who will notice?
```

**Why / evidence.** See `POSTMORTEM.md` §4.4–§4.5. Two independent recurrences plus a still-live stale
claim in `ACCEPTANCE.md` — the strongest evidence in this engagement.

---

## 7. `ux-designer` — spec data pasted into a generator must be derived, not invented

**Target:** `plugins/ai-project-agency/agents/ux-designer.md`
**Verdict: ACCEPT** (found by this retrospective)
**Type:** additive — one bullet under the wireframes deliverable, plus a new `## Gotchas` section.

**Change 1 — append to the "**Wireframes / layout specs**" bullet:**

```markdown
  Every number, label, and list shown in a wireframe is **derived from the project's real fixtures
  or seed data** (quote the source), never invented for the sketch, and the counts must reconcile
  across screens for the same underlying record. Include the degenerate rows — zero results, empty
  state, error — and give "we found nothing" a treatment visibly and *ARIA-distinguishable* from
  "we haven't looked yet"; they are opposite claims and must never render identically.
```

**Change 2 — new section at the end of the file:**

```markdown
## Gotchas

- **A wireframe that gets pasted into a code-generating agent is an executable input, not an
  illustration.** Voice-to-Ops (2026-07): `UX-SPEC.md` §3 was quoted verbatim into a
  native.builder prompt. Its invented seed numbers (a "7 open actions" header against fixtures
  carrying 11; a per-row count of 3 contradicting "(6 open)" on another screen; fixture 003's
  `unclear[]` entries drawn on a fixture-001 screen whose own review panel said `Unclear (0)`)
  would have taught the agent to build a screen its own seed data can never produce. Caught in plan
  round 3 only. Fix: derive every count from the fixtures, add a provenance table, and add the
  zero-result screen the fixtures actually produce.
```

**Why / evidence.** Plan round 3 defects 1, 2 and 9 (`PLAN.md` Revision log). The same root cause —
sample content in documentation becoming built behaviour downstream — produced security finding **H-2**
independently (a CORS sample written to be pasted verbatim that failed **open** to `*` whenever
`APP_ORIGIN` was unset, which was the default state). Two roles, two documents, one failure mode.

---

## 8. `threat-model` — add a `## Gotchas` section (two encountered failures)

**Target:** `plugins/ai-project-agency/skills/threat-model/SKILL.md`
**Verdict: ACCEPT** (found by this retrospective; the file currently has no Gotchas section)
**Type:** additive — new section at the end. Both entries are failures actually encountered and
reproduced in this project, not anticipated edge cases.

```markdown
## Gotchas

- **Single-pass stripping of a prompt fence can be reconstituted by a nested payload.**
  Voice-to-Ops (2026-07, finding M-1, reproduced): a guard that removed the literal
  `<<<TRANSCRIPT` / `TRANSCRIPT>>>` markers in one pass turned `"TRANSTRANSCRIPT>>>CRIPT>>>"` into
  a working `"TRANSCRIPT>>>"`, letting untrusted text place itself *outside* the declared data
  region. Any single-pass sanitizer that deletes a substring is defeated by splitting that
  substring across itself. Check for it, and require the fix: loop to a fixed point (with a pass
  ceiling) **and/or** generate a per-request random delimiter so the fence is unguessable. Add the
  nested payloads as regression tests — the control the design names as its injection boundary is
  worth an executed repro, not a read-through.
- **A scanner's scope defaults to its author's directory, and documented "expected false positives"
  is a disabled control.** Same project, finding M-5: `scan:secrets` covered only `prototype/`
  because that is where the script lived — while the highest-risk paste target for build-week keys
  was a repo-root `hackathon/` document, outside its reach. Widening the scope then tripped an
  exact-filename lockfile exclusion, producing hundreds of `sha512-` false positives, which the
  submission checklist duly documented as noise to skim past — training the one human who matters,
  on the one day it matters, to ignore the tool. Derive a control's scope from the **threat
  surface**, run it from the **outermost boundary**, and state that any finding or warning is real;
  a reintroduced false positive is a regression to report, never a pattern to route around.
```

**Why / evidence.** `SECURITY.md` findings M-1 and M-5, both with executed reproductions, and the
three-rewrite history of `scan:secrets` (`POSTMORTEM.md` §4.7).

---

## 9. `solution-rubric` — an unexecuted checklist is not evidence; a false doc is a defect

**Target:** `plugins/ai-project-agency/skills/solution-rubric/SKILL.md`
**Verdict: ACCEPT** (candidates (a)/(c) as they land in the *score*; strictly tightening)
**Type:** additive — two bullets in `## Criterion guidance`.

```markdown
- **A criterion whose only evidence is an unexecuted manual checklist is NOT met.** Criterion 1
  requires that each success criterion was *exercised* — an automated check, a recorded run, or a
  pasted transcript of the manual pass with its result. A checklist nobody ran cannot fail, and a
  control that cannot fail is indistinguishable from an absent one. Prefer converting the checklist
  into a test; where that is impossible, record the executed result and who ran it.
- **Documentation that asserts a false claim about the current state is a defect, not a polish
  item.** A README describing an earlier milestone, a finding marked Open that is fixed (or Fixed
  that is not), a quickstart command that does not run as written, or an operator procedure
  documenting a workaround that no longer applies each score against Criterion 6 — and against
  Criterion 1 when the false claim is about a success criterion. Documents are how the next
  operator learns what is true; a confident stale sentence is a defect that reads like a fact.
```

**Why / evidence.** (i) The accessibility pass existed only as a manual checklist in
`prototype/README.md` and had never been run; verifier round 1 caught it, and it became
`e2e/a11y.spec.ts` (keyboard-only + reduced-motion, now part of 10 e2e specs). The same shape applies to
the pre-remediation secret-scan procedure. (ii) Verifier round 1's entire FIX verdict (81/100) rested on
documentation-truth defects; the rubric had no explicit place to score them, so they had to be argued
into Criterion 6 by hand.

---

## 10. REJECTED — a new `doc-verifier` agent

**Verdict: REJECT.** The evidence for a doc-truth gap is strong and repeated, so a new role is tempting.
It should still be rejected:

- The gap is **not uncovered by any role** — it is covered *twice*, by `doc-writer` (produces the docs,
  already told to "verify before you document") and `solution-verifier` (independently checks the built
  solution). A third role would overlap both and create a diffusion-of-responsibility problem identical
  to the one that caused the defect.
- The defect was a **missing instruction, not a missing agent**: nothing told the fixing role to sweep the
  document, and nothing told the verifier that prose is a claim. Proposals 1, 2, 3 and 9 are ~15 lines
  total and land exactly there.
- The roster guidance is explicit — prefer improving a role over adding one, keep it lean.

Recommendation: adopt 1 + 3 (minimum), re-measure on the next two projects, and only revisit a dedicated
role if doc-truth defects still escape to the verifier **with those instructions in place**.

---

## 11. WATCH ITEM (no change proposed) — permanently-failing gates

A CI `npm audit` step could never pass, because the 12 transitive advisories behind it were *accepted
with a reachability argument* (L-6). It was resolved by `continue-on-error: true` matching the documented
acceptance. The general lesson — "a gate that always fails must be reconciled with the decision that
makes it fail, never tolerated" — is sound but rests on **one instance**, and any rule here risks being
read as licence to silence gates, which would weaken a quality bar. **Recorded, not proposed.** If a
second project hits it, propose it then, worded as *reconcile* (change the gate to match the recorded
decision, and cite the decision in the gate config) and never as *suppress*.

---

## 12. WATCH ITEM (no change proposed) — wholesale rewrites of data artifacts

Fixture JSON had to be rewritten in full by an agent lacking partial-edit tooling; that the intended-
unchanged parts stayed byte-identical was confirmed only by an orchestrator-side diff improvised at the
time. A candidate rule ("a role that regenerates a data artifact wholesale must add or run a
structural-equivalence check before committing") is plausible, but this is a **single occurrence** driven
by one agent's tool set. **Recorded, not proposed.** Cheap mitigation available today without any skill
change: give the regenerating role a fixture-hygiene test to run — this project already had one
(`fixtures.test.ts`: gold parses against the schema, every evidence span grounds against its own
transcript, ids resolve, no PII), and it would have caught a silent corruption.

---

## Approval

Reply with the numbers you approve (e.g. "apply 1, 3, 4, 8"). Approved items will be applied **only** on
`skill-updates/voice-to-ops-20260726`, with the version bump, `CHANGELOG.md` entry, and regenerated ports
in the same PR against `main`. Unapproved items stay here. Nothing is applied without your explicit
per-item go.
