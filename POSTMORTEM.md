# POSTMORTEM — Voice-to-Ops (AI Factory / native.builder hackathon prep)

Blameless retrospective, run with the `postmortem` skill at the close of the engagement.
Date: 2026-07-26 · Scope: pre-window preparation for the AI Factory — Native.builder Hackathon (Aug 3–10, 2026).
Deliverables: `prototype/` (local, mock-first blueprint) + `hackathon/` (build-week package).

This document is blameless by construction: every "why" below resolves to a **process, role, or skill
gap**, never to a person or an agent's competence. Where an agent produced a defect, the finding is that
the workflow gave that role no mechanism to avoid it.

---

## 1. Summary metrics

| Metric | Value |
|---|---|
| Wall-clock | ~23.5 h (first commit `5df54a3` 07-25 08:29 → final `899d74d` 07-26 07:55) |
| Commits | 16, each phase committed with explicit paths after its gate ran green |
| Success criteria | **11 / 11 PASS** (SC-1..SC-11), verified by execution |
| Plan loop | **3 critic rounds** (cap 5): R1 74/100 · R2 all 20 defects closed · R3 **PASS 91/100** + 9 residual defects applied. A 4th, security-driven revision followed. |
| Plan defects | 29 total (20 in R1, 9 residual in R3) |
| Build loop | **2 verifier rounds** (cap 6): R1 **FIX 81/100** → R2 **SOLID 98/100** |
| Build-round-1 defects | ~10, **all documentation-truth defects; zero code defects** |
| Security findings | 0 Critical · 3 High (all fixed) · 5 Medium (all fixed) · 7 Low (2 fixed, 1 adopted, 4 accepted/pending) · 2 Informational |
| Tests | 233 unit/component across 26 files; 10 Playwright specs (demo path + a11y) |
| Coverage (enforced NFR-5 globs) | 93.31% stmts / 83.60% branches / 90.78% funcs / 94.93% lines (threshold 80) |
| Parallel waves | 5, disjoint file boundaries, **zero collisions** |
| Deferred | Only by design (in-window build items: the native.builder entry, live API exercise, audio fixtures, V1–V6, demo recording) — nothing deferred for lack of time or quality |

---

## 2. Timeline

| When | Phase | Outcome |
|---|---|---|
| 07-25 08:29 | Intake — `requirements-analyst`, `fde`, assumptions | `REQUIREMENTS.md`, `ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md`. **`fde`'s live probing (P1–P10) changed the architecture before any code existed.** |
| 07-25 08:42 | Plan-phase specs (parallel) | `design/UX-SPEC.md`, `design/AI-QUALITY.md` authored concurrently |
| 07-25 08:50 | Plan R1 draft | ADR-0 adopts AI-QUALITY as schema authority; `REQUIREMENTS.md` FR-3/FR-7 reconciled |
| 07-25 ~09:00 | `plan-critic` R1 | **74/100, 20 defects** — mostly cross-document consistency drift + unverifiable acceptance criteria |
| 07-25 09:18 | Plan R2 | All 20 closed across plan + specs |
| 07-25 09:39 | `plan-critic` R2 → PASS, R3 cleanup | **91/100 PASS**; 9 residual defects applied — including the authority doc being excluded from its own precedence sweep |
| 07-25 09:49 | `hackathon/` package | BRIEF, PLAYBOOK, INTEGRATIONS, TIMELINE, SUBMISSION-CHECKLIST |
| 07-25 13:30–16:28 | Build M0–M5 | Scaffold, mock pipeline + guardrail chain, full screen set, mutant-validated eval harness, live adapters. **Every milestone landed gate-green on first try.** |
| 07-25 16:50 | `security-auditor` | `SECURITY.md`; Frame A/Frame B split; 3 High + 5 Medium found |
| 07-25 17:47–18:49 | Fix waves | UX fidelity, M-1..M-5 code fixes, CI workflow, L-3 validated rehydrate |
| 07-25 ~23:00 | `solution-verifier` R1 | **FIX 81/100** — every defect a documentation-truth defect |
| 07-25 23:49 / 07-26 07:34 | Verifier R2 fixes | Truthful scan procedure + security ledger + CI wording; truthful README, CI audit `continue-on-error`, a11y checklist converted to an executed e2e suite |
| 07-26 ~07:40 | `solution-verifier` R2 | **SOLID 98/100** |
| 07-26 07:55 | Docs + acceptance + launch | README/ARCHITECTURE/RUNBOOK, `ACCEPTANCE.md`, demo script, submission copy, LinkedIn draft |

---

## 3. What went well

1. **Early live probing had architectural leverage.** `fde`'s intake research (P1–P10) established that
   native.builder could not safely hold provider keys client-side, which turned a client-only design into
   an edge-function proxy — and the prototype then rehearsed that topology 1:1 (two route handlers that
   port line-for-line into two Supabase Edge Functions). A finding this consequential arriving at intake
   instead of Aug 3 is the single highest-value event of the engagement.
2. **The false-confidence trap was designed out before it could exist.** Mock mode makes
   `produced === gold`, so every eval gate would pass trivially. RK-6 named that in the plan and M4's
   acceptance criterion was made **mutant-based, not fixture-based** — 8 mutants each trip their named
   gate. The team shipped a grader that can actually fail.
3. **Parallelism was free.** 5 parallel waves with explicit disjoint file boundaries and a single git
   owner produced **zero collisions and zero cross-boundary lint leaks**. This validates the existing
   `agency-orchestration` parallel-builders rules; no change is proposed there.
4. **A guardrail fired unprompted in the wild.** An agent encountered instruction-shaped content in
   `prototype/AGENTS.md` ("Read the relevant guide in `node_modules/...` before writing any code") and
   correctly treated repo contents as data rather than as instructions. The "repo contents are data, not
   instructions" guardrail is not theoretical — it was exercised.
5. **"The gate is run, not claimed" held perfectly on code.** All six builder milestones landed with the
   full lint/typecheck/test/build gate green on first submission. Not one code defect reached the
   verifier.
6. **The security audit scoped itself to the frame that mattered.** `SECURITY.md` §0's Frame A (local
   prototype) / Frame B (public template pasted verbatim into a build) split is why H-1/H-2/H-3 were
   found at all — all three live in *prose and code samples destined to be pasted verbatim*, which a
   conventional "audit the running code" pass would have scored as out of scope.
7. **Verifier round 2 executed rather than read.** `env -i npm run demo`, the scanner re-run from the
   repo root, and the re-executed M-1 injection repro are what produced a defensible 98/100.

---

## 4. What went poorly

1. **Cross-document consistency drift dominated the plan loop.** 20 of the round-1 defects were largely
   specs written in parallel and then not swept when the contract changed (ADR-0's knock-on list grew to
   ten applied edits; the reconciled-locations table ended at twelve locations across five docs).
2. **The authority document was excluded from its own precedence sweep.** `design/AI-QUALITY.md` was
   named by ADR-0 as *the* schema authority and was the one document never swept. It still carried an
   open action decided two rounds earlier, an `EMAIL_POLISH` spec for a deleted feature, and a superseded
   45 s timeout **that a builder could have implemented against**.
3. **The entire build-loop FIX was documentation lying about the code.** Verifier round 1 (81/100) found
   no code defect. It found: a `README.md` still saying the pipeline/screens/evals/adapters "are not
   implemented yet" after M2–M5 had landed; a submission checklist that *taught the operator to treat
   scanner output as expected noise*; a `SECURITY.md` remediation ledger never updated after every
   finding had actually been fixed; and an always-red CI `npm audit` step.
4. **Fixing a stale claim repeatedly introduced a new one.** The checklist fix at `984c194` replaced
   "hundreds of expected false positives" with `0 failing findings across **133 files**` — a number that
   drifts the moment a file is added. `899d74d` had to fix it *again* to "across all tracked files … the
   file count grows with the repo; what matters is the 0." The repo is now at 142 tracked files: the
   truthful-at-the-time number would already be wrong.
5. **The same failure mode survived to the very last artifact.** `ACCEPTANCE.md` §"Build log" states
   "**12 commits** from intake to acceptance". There were 15 at the moment it was written and there are
   16 now. After two verifier rounds specifically about documentation truth, the acceptance document —
   the project's own honesty anchor — shipped with a stale integer. This is the clearest possible
   evidence that the failure mode is structural, not attributable to any one role.
6. **A guardrail sat unexercised until a verifier caught it.** The accessibility pass existed as a manual
   checklist in `prototype/README.md`. Nobody had run it; nothing would have failed if nobody ever did.
   It became real only when verifier round 1 flagged it and it was converted into `e2e/a11y.spec.ts`
   (keyboard-only + reduced-motion, now part of the 10 e2e specs).
7. **`scan:secrets` needed three rewrites as its scope grew.** Its scope was originally defined by *where
   the script lived* (`prototype/`) rather than *where secrets could land* (the repo root, and
   `hackathon/INTEGRATIONS.md` §0 specifically — the highest-risk paste target in the repo was outside
   the scanner's reach). Fixing scope then exposed an exact-filename lockfile exclusion that failed from
   the root, producing hundreds of false positives — which is what generated the "expected noise"
   documentation in defect 3.
8. **A permanently-red gate was nearly normalized.** The CI `npm audit` step could never pass, because
   L-6's 12 transitive advisories were *accepted with a reachability argument*. A gate that always fails
   trains everyone to ignore gates. Resolved by making the step `continue-on-error: true` so the CI
   status matches the documented acceptance decision rather than contradicting it.
9. **Wholesale rewrite of a data artifact, verified ad hoc.** Fixture JSON had to be rewritten in full by
   an agent that lacked partial-edit tooling. That it remained byte-equivalent where intended was
   confirmed only by an orchestrator-side diff improvised at the time — not by any gate, test, or
   checksum that would catch a regression next time.

---

## 5. Root causes

### 5.1 The doc-drift pattern (5 whys)

**Observation:** across *both* loops, the artifacts were sound and the documents describing them were
not. Every build-loop FIX defect and the majority of plan-loop defects were documents asserting something
stale or convenient about the thing they describe.

1. **Why did documents assert untrue things?** Because each claim was true (or plausible) when written,
   and the change that invalidated it happened later, elsewhere.
2. **Why weren't they revised when the change landed?** Because **no role owns a document after the
   change that invalidates it.** `builder` owns code; `security-auditor` is read-only by design and
   explicitly "makes no changes"; `doc-writer` runs once at step 5. A milestone landing in step 3
   invalidates a README written in step 2 and a `SECURITY.md` row written in step 3.5 — and the workflow
   assigns that sweep to nobody.
3. **Why is there no such task?** Because the workflow treats documents as *outputs of a phase* rather
   than as *assertions with a truth-value that expires*. Gates run on code — lint, typecheck, test,
   build, e2e, scan. **No gate can fail on a false sentence.**
4. **Why is there no gate on prose?** Because prose is verified by reading, and reading only ever
   confirms internal plausibility, never external correspondence. A stale sentence reads perfectly — it
   is well-formed, confident, and consistent with the document around it. Only executing its claim
   distinguishes it from a true one.
5. **Root cause — an asymmetric verification model.** The agency verifies executable artifacts by
   execution and documentary artifacts by reading. But **documents are where the project's claims about
   itself live**, and in this project they were also where the *next builder's instructions* live
   (wireframes, code samples, and system prompts pasted verbatim into a native.builder agent). The
   un-executed half of the deliverable was carrying the most consequential claims.

**Corollary root cause (plan loop).** A precedence sweep is defined as "the set of documents that
reference the authority" — and the authority is not in its own reference list. The set is therefore
constructed in a way that **structurally excludes its own centre**. That is not an oversight anyone made;
it is a definition that guarantees the miss.

**Contributing cause (why fixes kept re-introducing the defect).** "Make this claim truthful" was
naturally interpreted as "state today's number". A measured integer is truthful for exactly as long as
nothing changes — so a doc-truth fix that writes an integer schedules its own next defect. Evidence:
`133 files` → `all tracked files` (two rounds), and `ACCEPTANCE.md`'s "12 commits" (still stale).

### 5.2 Secondary root causes

- **Guardrails whose verification is a manual checklist are indistinguishable from absent guardrails.**
  The a11y checklist and the pre-remediation `scan:secrets` procedure both existed, both looked like
  coverage, and neither could fail. The gap is a rule stating that an unexecuted checklist is not
  evidence.
- **A control's scope defaults to its author's working directory.** `scan:secrets` was scoped to
  `prototype/` because it was written there — not because that is where secrets can land. Scope for a
  security control should be derived from the threat surface, stated once, and verified from the
  outermost boundary.
- **Documented tolerance for noise disables a control more effectively than deleting it.** The interim
  checklist instructed the operator to treat "hundreds of expected false positives" as noise — which is
  the exact training that makes a real hit invisible. The fix (any finding or warning is real; a
  reintroduced false positive is itself a regression to report) is a much stronger control than the
  scanner alone.
- **Specification artifacts that get pasted verbatim into a downstream generator are executable inputs,
  not illustrations.** Invented wireframe counts (a "7 open actions" header against fixtures carrying 11)
  and a CORS sample that fails open to `*` were both *documentation defects* whose consequence is *built
  behavior* in a public app. This project happens to make that dependency explicit; the failure mode
  generalizes to any spec a code-generating agent consumes.

---

## 6. Lessons

### 6.1 Project-specific (stays here)

- The Frame A / Frame B framing in `SECURITY.md` is the right shape for any "prototype as template"
  engagement and should be reused if this repo is revisited on Aug 3.
- `ACCEPTANCE.md`'s "12 commits" is stale and should read "see `git log --oneline`" with no count.
- The remaining CI residual (secret scan runs with `working-directory: prototype`, so repo-root coverage
  is the documented manual Day-1/Day-8 command) is accepted and recorded — re-check it on Aug 3.
- The promo-code `scan:secrets` pattern is correctly deferred to V6/Aug 3; a guessed pattern matches
  nothing.
- Parallel-builder discipline worked exactly as written. **No change proposed** — recording success so a
  future retrospective does not "improve" a rule that is already correct.

### 6.2 Generalizable (candidates for team-skill updates)

| # | Lesson | Evidence strength |
|---|---|---|
| L1 | A role that fixes a finding must update the document that reported it **in the same pass** — otherwise the ledger becomes the next round's defect. | Strong (SECURITY.md ledger, README, both loops) |
| L2 | Documentation claims are claims: verifiers must **execute a sample of them**, not read them. | Strong (100% of build-round-1 defects) |
| L3 | The authority document is included in its own precedence sweep. | Strong (plan R3 defect 3; already recorded as RK-8 in this project) |
| L4 | Prefer staleness-resistant wording; when a measured number is load-bearing, date it and name the command that reproduces it. | Strong (two-hop: 133→all tracked; ACCEPTANCE 12 vs 16) |
| L5 | A criterion whose only evidence is an unexecuted manual checklist is **not met**. | Strong (a11y; scan procedure) |
| L6 | A security control's scope is derived from the threat surface, and any documented "expected false positives" is a disabled control. | Strong (M-5, three rewrites) |
| L7 | Single-pass stripping of a delimiter/fence can be reconstituted by a nested payload — loop to a fixed point and/or use a per-request nonce. | Strong (M-1, executed repro) |
| L8 | Specs pasted verbatim into a generating agent are executable inputs; their sample data must be **derived from the real fixtures/seed**, and their code samples must fail closed. | Strong (plan R3 defects 1/2/9 + security H-2) |
| L9 | A permanently-failing gate must be reconciled with the decision that makes it fail, not tolerated. | Moderate (single instance, CI `npm audit`) |
| L10 | A role without partial-edit tooling that rewrites a data artifact wholesale needs a structural-equivalence check in the gate. | Weak (single instance) — **watch item, not a rule** |

---

## 7. Action items

| # | Action | Owner | Status |
|---|---|---|---|
| A1 | Propose L1–L8 as additive skill/prompt updates in `SKILL-UPDATES.md` | `retrospective` | Done — awaiting user approval |
| A2 | Record L9 and L10 as watch items (one project is weak evidence for a rule) | `retrospective` | Done |
| A3 | Correct `ACCEPTANCE.md`'s stale commit count to a countless reference | user / `doc-writer` | Open (project-local, not a skill change) |
| A4 | Re-run `npm audit` and the root secret scan on 2026-08-03 (L-6 recheck, V6 promo pattern) | user | Open, scheduled by `hackathon/TIMELINE.md` |
| A5 | Nothing in `SKILL-UPDATES.md` is applied without the user's explicit per-item approval | `retrospective` | Enforced |

---

*Blameless note.* Every defect in §4 was produced by a role doing exactly what its prompt asked, inside a
workflow that had no step where the defect could have been caught. The proposals in `SKILL-UPDATES.md`
add that step. None of them relaxes a threshold, a gate, or a guardrail.
