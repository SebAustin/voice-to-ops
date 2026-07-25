import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// A key-like public env var name is: prefix "NEXT_PUBLIC_", then anything,
// then one of these suffixes. Those variables are bundled into client JS
// (PLAN.md §4.6, §10), so a match here means a key/secret has leaked into a
// public var name. Built from parts so this file's own selector strings
// don't trip the rule they define.
const bannedEnvSuffix = ["KEY", "SECRET", "TOKEN", "PASSWORD", "CREDENTIAL"].join("|");
const publicEnvPrefix = ["NEXT", "PUBLIC"].join("_") + "_";
const bannedPublicEnvRegex = `/^${publicEnvPrefix}.*(${bannedEnvSuffix})/i`;
const bannedPublicEnvMessage = [
  "Env var naming: a",
  publicEnvPrefix + "*",
  "variable is bundled into client JS and must never hold a key/secret/token/credential.",
  "See PLAN.md §4.6.",
].join(" ");

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Model output and any user-derived text render as text nodes only.
      "react/no-danger": "error",
    },
  },
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Identifier[name=${bannedPublicEnvRegex}]`,
          message: bannedPublicEnvMessage,
        },
        {
          selector: `Literal[value=${bannedPublicEnvRegex}]`,
          message: bannedPublicEnvMessage,
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Project-specific:
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
  ]),
]);

export default eslintConfig;
