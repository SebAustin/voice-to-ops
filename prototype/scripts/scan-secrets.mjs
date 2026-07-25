#!/usr/bin/env node
/**
 * Repo-local secret scanner (PLAN.md §10 — "a repo-local `npm run scan:secrets`
 * greps tracked files for provider key patterns and exits non-zero").
 *
 * No remote script execution, no external service call, no dependency beyond
 * Node's stdlib (NFR-1, NFR-2). Scans git-tracked files under this directory
 * (falls back to a plain directory walk if `git` is unavailable) for:
 *
 *  1. Hardcoded, non-empty assignments to a *_KEY / *_SECRET / *_TOKEN /
 *     *_PASSWORD / *_CREDENTIAL variable with a plausibly-real value.
 *  2. `.env.example` specifically: every `*_KEY=` / `*_SECRET=` line must be
 *     empty — it is the one file allowed to *name* these vars, never fill them.
 *  3. Common provider/cloud key shapes (AWS access key id, Supabase
 *     `sb_secret_...`, PEM private-key blocks, bare `Bearer <token>` literals).
 *
 * NOT enumerated yet: a Speechmatics/Featherless *promo code* pattern. The
 * organizers have not published a code format as of this writing (codes are
 * TBA — REQUIREMENTS.md R-1, DEPLOYMENT-CONTEXT.md §3); that pattern is
 * scheduled to be added on Aug 3 once the real format is known (see
 * PLAN.md §5.3 V6). Recorded here, not silently deferred.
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
 * PLAN.md §10's literal "greps tracked files", deliberately: a file added in
 * this same working session and not yet `git add`-ed is exactly the file a
 * scan run right before a commit most needs to catch. Still respects
 * `.gitignore` (`--exclude-standard`), so `.env.local` etc. stay excluded.
 *
 * @returns {string[]} paths relative to ROOT
 */
function listCandidateFiles() {
  try {
    const output = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    return output.split("\n").filter(Boolean);
  } catch {
    // Not a git repo (or git unavailable) — fall back to a manual walk.
    return walk(ROOT).map((abs) => relative(ROOT, abs));
  }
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

const KEY_LIKE_NAME = "[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)[A-Z0-9_]*";

/**
 * Each rule: { id, description, test(line) => boolean }. Kept as small,
 * named, independently-testable predicates rather than one giant regex.
 */
const RULES = [
  {
    id: "hardcoded-key-assignment",
    description: "Non-empty assignment to a *_KEY/*_SECRET/*_TOKEN/*_PASSWORD/*_CREDENTIAL variable",
    test: (line) => {
      // Value charset is deliberately narrow (secret-shaped: base64/hex/URL-safe
      // token characters only) so this never matches a regex source string, a
      // sentence, or other prose that merely mentions "key"/"secret" — e.g. this
      // very file's own rule descriptions and pattern-building strings.
      const match = line.match(new RegExp(`\\b(${KEY_LIKE_NAME})\\s*[:=]\\s*['"]?([A-Za-z0-9_\\-./+=]{8,})['"]?`));
      if (!match) return false;
      const value = match[2];
      return !/^(process\.env)/.test(value);
    },
  },
  {
    id: "aws-access-key-id",
    description: "AWS access key id shape (AKIA...)",
    test: (line) => /\bAKIA[0-9A-Z]{16}\b/.test(line),
  },
  {
    id: "supabase-secret-key",
    description: "Supabase sb_secret_ key (browser must only ever hold sb_publishable_)",
    test: (line) => /\bsb_secret_[A-Za-z0-9]+/.test(line),
  },
  {
    id: "pem-private-key-block",
    description: "PEM private key block",
    test: (line) => /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(line),
  },
  {
    id: "bearer-token-literal",
    description: "Hardcoded Bearer token literal",
    test: (line) => /\bBearer\s+[A-Za-z0-9\-_.]{20,}/.test(line),
  },
];

/** `.env.example` is allowed to *name* key vars, but every value must be empty. */
function checkEnvExampleLine(line) {
  const match = line.match(new RegExp(`^\\s*(${KEY_LIKE_NAME})\\s*=\\s*(.*)$`));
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
  const lines = content.split("\n");
  lines.forEach((line, index) => {
    if (isEnvExample) {
      const envIssue = checkEnvExampleLine(line);
      if (envIssue) {
        hits.push({ path, line: index + 1, id: "env-example-non-empty-value", message: envIssue });
      }
      return; // .env.example lines are otherwise expected to name these vars
    }
    for (const rule of RULES) {
      if (rule.test(line)) {
        hits.push({ path, line: index + 1, id: rule.id, message: rule.description });
      }
    }
  });
  return hits;
}

function main() {
  const files = listCandidateFiles();
  const allHits = files.flatMap(scanFile);

  if (allHits.length === 0) {
    console.log(`[scan:secrets] OK — 0 findings across ${files.length} tracked files.`);
    process.exit(0);
  }

  console.error(`[scan:secrets] FAIL — ${allHits.length} finding(s):\n`);
  for (const hit of allHits) {
    console.error(`  ${hit.path}:${hit.line}  [${hit.id}]  ${hit.message}`);
  }
  console.error("\nRemove or redact the above before committing. See PLAN.md §10 / §4.6.");
  process.exit(1);
}

main();
