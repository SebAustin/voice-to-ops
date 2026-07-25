import { loadEnv } from "@/lib/config/env";

/**
 * `GET /api/health` — mode + model name only, **never** a key or a key
 * prefix (PLAN.md §10).
 */
export async function GET(): Promise<Response> {
  const env = loadEnv();
  return Response.json({
    ok: true,
    mode: { speechmatics: env.speechmatics.mode, featherless: env.featherless.mode },
    model: env.featherless.model,
  });
}
