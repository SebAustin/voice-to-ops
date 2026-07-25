#!/usr/bin/env node
/**
 * Repo-local secret scanner — implements PLAN.md §10's enumerated pattern
 * table verbatim (Round 3). Repo-owned tooling only: no remote script
 * execution, no external service call, no dependency beyond Node's stdlib
 * (NFR-1, NFR-2).
 *
 * SECURITY.md M-5 — runnable from either directory: `npm run scan:secrets`
 * from `prototype/` (the documented day-to-day command), or
 * `node prototype/scripts/scan-secrets.mjs` from the **repo root** before a
 * commit — the root run is the one that actually covers `PLAN.md`,
 * `ASSUMPTIONS.md`, `DEPLOYMENT-CONTEXT.md` and everything under
 * `hackathon/`, which is exactly where a Day-1 promo code or pasted key
 * lands (`hackathon/INTEGRATIONS.md` §0). `ROOT = process.cwd()` below picks
 * up whichever directory the scanner is invoked from.
 *
 * Patterns (PLAN.md §10):
 *   1. `sk-[A-Za-z0-9]{20,}`                                    — OpenAI-style keys
 *   2. featherless(-|_)?(api)?(-|_)?key\s*[:=]\s*\S+ (ci)        — Featherless key assignment
 *   3. speechmatics(-|_)?(api)?(-|_)?key\s*[:=]\s*\S+ (ci)       — Speechmatics key assignment
 *   4. `eyJ...\...\.` (JWT shape)                                — a pasted temporary key (P5)
 *   5. `sb_secret_...`                                           — Supabase secret key (FAIL)
 *   6. `sb_publishable_...`                                      — WARN only, never FAIL
 *   7. `[A-Za-z0-9_-]{32,}` in `.env*`/`.json`/`.ts`/`.md`,       — generic high-entropy catch-all,
 *      excluding the allowlist below                               allowlisted below
 *
 * Plus, kept from the prototype's own M1 addition (not in PLAN's table but
 * cheap and still useful): `.env.example` must carry only empty values.
 *
 * NOT enumerated yet: a Speechmatics/Featherless *promo code* pattern. The
 * organizers have not published a code format as of this writing (codes are
 * TBA — REQUIREMENTS.md R-1, DEPLOYMENT-CONTEXT.md §3); PLAN.md §10 says to
 * add it on Aug 3 once the real shape is known (§5.3 V6) — guessing it now
 * would add a rule that matches nothing.
 */

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();

const IGNORED_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".next",
  "out",
  "build",
  "coverage",
  "playwright-report",
  "test-results",
]);

/**
 * Tracked files, plus untracked-but-not-gitignored files — broader than
 * PLAN.md §10's literal "scans tracked files only", deliberately: a file
 * added in this same working session and not yet `git add`-ed is exactly
 * the file a scan run right before a commit most needs to catch. Still
 * respects `.gitignore` (`--exclude-standard`), so `.env.local` etc. stay
 * excluded. Any `package-lock.json` is excluded explicitly below — its
 * content is third-party integrity hashes, not this repo's secrets.
 *
 * `git ls-files` reports paths relative to the invocation directory, not the
 * repo root (SECURITY.md M-5): run from `prototype/`, the lockfile is
 * `"package-lock.json"`; run from the repo root, it is
 * `"prototype/package-lock.json"`. `endsWith` (not an exact-string compare)
 * is what makes the exclusion hold in both cases.
 *
 * @returns {string[]} paths relative to ROOT
 */
function listCandidateFiles() {
  let files;
  try {
    const output = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    files = output.split("\n").filter(Boolean);
  } catch {
    files = walk(ROOT).map((abs) => relative(ROOT, abs));
  }
  return files.filter((f) => !f.endsWith("package-lock.json"));
}

function walk(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (IGNORED_DIR_NAMES.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(abs));
    } else if (entry.isFile()) {
      files.push(abs);
    }
  }
  return files;
}

/**
 * The generic 32+-char catch-all (rule 7) needs an allowlist or it drowns in
 * false positives (PLAN.md §10) — every entry carries a one-line reason.
 * Matched against the full 32+ char run found on a line, not the whole line.
 */
const GENERIC_RULE_ALLOWLIST = [
  { pattern: /^meta-llama\/Llama-3\.3-70B-Instruct$/, reason: "the public Featherless model name, not a secret" },
  {
    // SECURITY.md M-5 — belt-and-braces alongside the filename-based
    // package-lock.json exclusion above: catches an npm integrity hash
    // (`sha512-<base64>`) wherever one appears, including inside an
    // npm-shrinkwrap.json or any other lockfile variant not literally named
    // package-lock.json. `+`, `/` and `=` (valid base64 chars) are outside
    // the `[A-Za-z0-9_-]` run-extraction charset below, so a real hash is
    // seen here in `[A-Za-z0-9_-]`-only fragments, not as one full base64 run.
    pattern: /^sha512-[A-Za-z0-9_-]+$/,
    reason: "an npm package integrity hash, not a secret",
  },
];

function isAllowlisted(run) {
  return GENERIC_RULE_ALLOWLIST.some((entry) => entry.pattern.test(run));
}

/**
 * Rules 2/3 (PLAN.md §10) as literally specified — `key\s*[:=]\s*\S+` —
 * would also match this file's own rule descriptions, a Zod field
 * declaration (`FEATHERLESS_API_KEY: z.string().optional()`), and a test
 * fixture's obviously-fake placeholder (`"sm-key"`). This helper requires
 * the assigned value to actually be secret-shaped: at least 16 chars once
 * quotes are stripped, and not TypeScript code (rejects a value starting
 * with `z.`, `process.env`, or `${`).
 */
function isProviderKeyAssignment(line, nameRegex) {
  const match = line.match(new RegExp(`${nameRegex.source}\\s*[:=]\\s*['"]?([^\\s'";]{16,})['"]?`, "i"));
  if (!match) return false;
  const value = match[1];
  return !/^(z\.|process\.env|\$\{)/.test(value);
}

/**
 * Each rule: { id, severity, description, test(line) => boolean }.
 * `severity: "warn"` reports but never fails the gate (rule 6 — a
 * publishable key is safe in a browser, but one appearing in prep-phase
 * source means build-week config leaked backwards).
 */
const RULES = [
  {
    id: "openai-style-key",
    severity: "fail",
    description: "OpenAI-style key shape (sk-...), the shape Featherless issues on its OpenAI-compatible surface",
    test: (line) => /\bsk-[A-Za-z0-9]{20,}\b/.test(line),
  },
  {
    id: "featherless-key-assignment",
    severity: "fail",
    description: "A Featherless key assigned to a variable or config field",
    test: (line) => isProviderKeyAssignment(line, /\bfeatherless[_-]?(?:api[_-]?)?key\b/i),
  },
  {
    id: "speechmatics-key-assignment",
    severity: "fail",
    description: "A Speechmatics key assigned to a variable or config field",
    test: (line) => isProviderKeyAssignment(line, /\bspeechmatics[_-]?(?:api[_-]?)?key\b/i),
  },
  {
    id: "jwt-shape",
    severity: "fail",
    description: "A JWT — catches a pasted Speechmatics temporary key (P5)",
    test: (line) => /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./.test(line),
  },
  {
    id: "supabase-secret-key",
    severity: "fail",
    description: "A Supabase secret key that must never leave an Edge Function (P9)",
    test: (line) => /\bsb_secret_[A-Za-z0-9]+/.test(line),
  },
  {
    id: "supabase-publishable-key",
    severity: "warn",
    description: "A Supabase publishable key — safe in a browser, but build-week config leaking into prep",
    test: (line) => /\bsb_publishable_[A-Za-z0-9]+/.test(line),
  },
];

const GENERIC_RULE_EXTENSIONS = new Set([".env", ".json", ".ts", ".md"]);

function matchesGenericExtension(path) {
  if (path.endsWith(".env.example")) return false; // checked separately, and always empty by construction
  for (const ext of GENERIC_RULE_EXTENSIONS) {
    if (path.endsWith(ext) || path.includes(`${ext}.`)) return true;
  }
  return false;
}

/**
 * Shapes that are structured, readable identifiers rather than secrets —
 * real tokens are essentially never all-uppercase-with-underscores-only, a
 * pure letters-only camelCase word, or a run of all-lowercase hyphen/underscore
 * -separated words. Real secrets (base64/hex/URL-safe tokens) almost always
 * mix in digits, which disqualifies all three shapes below — and even a
 * hypothetical letters-only secret with this exact shape would still be
 * caught by the dedicated `sk-`/`sb_`/JWT rules regardless of this exemption.
 */
const CONSTANT_NAME_SHAPE = /^[A-Z_]+$/;
const CAMEL_CASE_WORD_SHAPE = /^[a-z]+(?:[A-Z][a-z]*)*$/;
const KEBAB_OR_SNAKE_WORD_SHAPE = /^[a-z]+(?:[-_][a-z]+)+$/;
/** A CSS custom property name (`--color-severity-critical-border`) — this
 * repo's design tokens, quoted in `design/UX-SPEC.md` and
 * `hackathon/NATIVE-BUILDER-PLAYBOOK.md`, only surfaced once M-5 fixed root
 * coverage to actually scan those `.md` files. No real secret starts `--`. */
const CSS_CUSTOM_PROPERTY_SHAPE = /^--[a-z]+(?:-[a-z0-9]+)*$/;

function looksLikePlainIdentifier(run) {
  return (
    CONSTANT_NAME_SHAPE.test(run) ||
    CAMEL_CASE_WORD_SHAPE.test(run) ||
    KEBAB_OR_SNAKE_WORD_SHAPE.test(run) ||
    CSS_CUSTOM_PROPERTY_SHAPE.test(run)
  );
}

/** Rule 7 — generic high-entropy catch-all, scoped to the file types PLAN.md §10 names. */
function findGenericHits(line) {
  const runs = line.match(/[A-Za-z0-9_-]{32,}/g);
  if (!runs) return [];
  return runs.filter((run) => !looksLikePlainIdentifier(run) && !isAllowlisted(run));
}

/** `.env.example` is allowed to *name* key vars, but every value must be empty. */
function checkEnvExampleLine(line) {
  const match = line.match(/^\s*([A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)[A-Z0-9_]*)\s*=\s*(.*)$/);
  if (!match) return null;
  const [, name, rawValue] = match;
  const value = rawValue.trim().replace(/#.*$/, "").trim();
  if (value.length > 0) {
    return `${name} must be empty in .env.example (found a non-empty value)`;
  }
  return null;
}

function scanFile(path) {
  const hits = [];
  let content;
  try {
    content = readFileSync(join(ROOT, path), "utf8");
  } catch {
    return hits; // unreadable (broken symlink, binary, race) — skip, don't crash the gate
  }
  if (/\.(png|jpg|jpeg|gif|ico|woff2?|ttf|eot|pdf|zip)$/i.test(path)) return hits;

  const isEnvExample = path.endsWith(".env.example");
  const genericApplies = matchesGenericExtension(path);
  const lines = content.split("\n");

  lines.forEach((line, index) => {
    if (isEnvExample) {
      const envIssue = checkEnvExampleLine(line);
      if (envIssue) {
        hits.push({ path, line: index + 1, id: "env-example-non-empty-value", severity: "fail", message: envIssue });
      }
      return;
    }
    for (const rule of RULES) {
      if (rule.test(line)) {
        hits.push({ path, line: index + 1, id: rule.id, severity: rule.severity, message: rule.description });
      }
    }
    if (genericApplies) {
      for (const run of findGenericHits(line)) {
        hits.push({
          path,
          line: index + 1,
          id: "generic-high-entropy",
          severity: "fail",
          message: `Unrecognized 32+ char token (${run.slice(0, 12)}…) — add to the allowlist with a reason if this is not a secret`,
        });
      }
    }
  });
  return hits;
}

function main() {
  const files = listCandidateFiles();
  const allHits = files.flatMap(scanFile);
  const failures = allHits.filter((h) => h.severity === "fail");
  const warnings = allHits.filter((h) => h.severity === "warn");

  for (const hit of warnings) {
    console.warn(`[scan:secrets] WARN  ${hit.path}:${hit.line}  [${hit.id}]  ${hit.message}`);
  }

  if (failures.length === 0) {
    console.log(`[scan:secrets] OK — 0 failing findings across ${files.length} files (${warnings.length} warning(s)).`);
    process.exit(0);
  }

  console.error(`[scan:secrets] FAIL — ${failures.length} finding(s):\n`);
  for (const hit of failures) {
    console.error(`  ${hit.path}:${hit.line}  [${hit.id}]  ${hit.message}`);
  }
  console.error("\nRemove or redact the above before committing. See PLAN.md §10 / §4.6.");
  process.exit(1);
}

main();
