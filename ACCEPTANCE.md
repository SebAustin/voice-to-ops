# ACCEPTANCE — Voice-to-Ops hackathon prep engagement

Date: 2026-07-26 · Final verdict: **SOLID (98/100)** by independent solution-verifier, round 2 of a max 6.
Scope: pre-window preparation for the AI Factory — Native.builder Hackathon (Aug 3–10, 2026).
Deliverable A: `prototype/` (local, mock-first blueprint). Deliverable B: `hackathon/` (build-week package).

## Success criteria — pass/fail (verified by execution, not by reading)

| SC | Criterion | Verdict | Evidence |
|----|-----------|---------|----------|
| SC-1 | One-command mock demo, zero config | **PASS** | `npm run demo` under `env -i`: server ready, `/api/health` reports both providers `mock`, demo path served. Documented as THE command in `prototype/README.md`. |
| SC-2 | lint, typecheck, test, build all exit 0 | **PASS** | Verifier-run: LINT/TYPECHECK/TEST/BUILD/E2E/SCAN exit codes all 0. 233 unit tests (26 files), 10 Playwright specs at acceptance; a post-acceptance review round (2026-07-26, SOLID 96/100) raised these to 307 tests / 31 files / 12 specs — see `reviews/2026-07-26-full-review.md`. |
| SC-3 | Schema rejection proven by test | **PASS** | 8 malformed payload fixtures each rejected; "never ok:true for a rejected payload" test; live route check returns typed error envelope. |
| SC-4 | ≥3 distinct fixture scenarios | **PASS** | 4 fixtures: 001 (5 findings/6 actions/3 materials), 002 (restraint case), 003 (hypothetical-trap), 004 (low-info → unclear[]). Byte-stable across runs. |
| SC-5 | Live mode is a config flip, not a code change | **PASS** | Factory identity check under live env → live adapters; under empty env → mocks; missing key fails fast with a named error. |
| SC-6 | Playbook maps every FR to a native.builder step | **PASS** | `hackathon/NATIVE-BUILDER-PLAYBOOK.md` §2: FR-1..FR-7 rows, zero unmapped. |
| SC-7 | Submission checklist covers every required artifact | **PASS** | 8 checkbox items covering all brief-required artifacts; DEMO-SCRIPT was ⚠ OPEN by design, now delivered by launch-comms. |
| SC-8 | No secrets committed, scan clean | **PASS** | Secret scan clean from `prototype/` and from repo root (all tracked files); procedure is fail-closed ("any finding is real"). |
| SC-9 | Eligibility statement present | **PASS** | `hackathon/BRIEF.md` §7 + `SUBMISSION-CHECKLIST.md` attestations (built in-window, native.builder-primary, prototype-not-ported). |
| SC-10 | Timeline spans the full window with buffer | **PASS** | `hackathon/TIMELINE.md` Aug 3–10, Day 7 buffer, Day 8 record+submit with slack. |
| SC-11 | Zero spend / zero deploy during prep, attested | **PASS** | No deploy config or hosting credentials in repo; A-12 attestation in `ASSUMPTIONS.md` (accurate re CI workflow being test-only). $0 spent; no keys exist. |

## Quality evidence

- Coverage over the enforced NFR-5 globs: **93.31% stmts / 83.60% branches / 90.78% funcs / 94.93% lines** (threshold 80, enforced).
- Eval harness: Gate A (8 blocking) and Gate B (7 target) all pass in mock mode, with the harness printing its own honesty caveats; grader validated by 8 mutants that each trip their named gate.
- Rules-baseline comparison: keyword extractor fails fixtures 002/003/004 exactly as the AI-fit argument predicts.
- Security: 0 Critical / 0 open High. 3 HIGH doc findings fixed, 5 MEDIUM code findings fixed, L-3+I-1 fixed — every remediation independently re-verified (including executed repro of the injection-fence fix). 12 transitive npm advisories accepted as L-6 with a reachability argument and an Aug-3 recheck.
- Accessibility: keyboard-only e2e pass and reduced-motion e2e pass; the one unreachable UI state (§5.3b warnings on fully-grounded demo fixtures) is disclosed and covered at component level instead of falsely ticked.

## Built / deferred / next

**Built (this engagement):** intake docs; PLAN.md through 3 critic rounds (PASS 91/100) + security round 4; prototype M0–M5 (scaffold, mock pipeline with guardrail chain, full screen set, mutant-validated eval harness, live adapters code-complete); hackathon package (BRIEF, PLAYBOOK, INTEGRATIONS, TIMELINE, SUBMISSION-CHECKLIST); SECURITY.md with remediation ledger; UX fidelity + security fix waves; CI workflow (inert until a remote exists); docs set + demo script + submission copy drafts (in flight at acceptance time — see git log).

**Deferred by design (build week, Aug 3–10):** the actual native.builder entry (eligibility requires in-window creation); live API exercise of Speechmatics/Featherless (no keys until promo codes drop); audio fixture recording (A-13); Day-1 verifications V1–V6; promo-code secret-scan pattern; demo video recording; submission.

**Next (user actions before Aug 3):** decide the A-14 plan tier ($20 Builder vs Free — no-revert and project-limit arguments recorded); watch for promo codes; skim `hackathon/TIMELINE.md` Day 1.

## Build log (commit history)

See `git log --oneline` — commits run from intake (`5df54a3`) through acceptance and retrospective; each phase was committed with explicit paths after its gate ran green. (The count grows with the repo; the log is the record.)
