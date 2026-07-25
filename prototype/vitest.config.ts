import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Unit/component test config (Vitest — native to the Vite/TS toolchain,
 * PLAN.md §6). Coverage thresholds match NFR-5's enforced globs exactly;
 * they are checked only by `npm run test:coverage`, not by the plain
 * `npm run test` used in the CI-equivalent gate (PLAN.md §9), since those
 * globs (`src/lib/**`, `src/features/jobs/**`, `src/features/report/**`)
 * are populated starting M2.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: { url: "http://localhost:3000" },
    },
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "evals/**/*.test.{ts,tsx}", "fixtures/**/*.test.{ts,tsx}"],
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "json"],
      include: ["src/lib/**", "src/features/jobs/**", "src/features/report/**"],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
