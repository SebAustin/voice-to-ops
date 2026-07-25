import { z } from "zod";
import { logEvent } from "@/lib/log";
import { applyInputGuardrails, MAX_TRANSCRIPT_CHARS } from "@/lib/report/guardrailsInput";
import { getStructurer } from "@/lib/providers/factory";

/**
 * `POST /api/structure` (PLAN.md §4.1/§4.4). Runs I-1..I-6 on the transcript
 * before calling the structurer; the structurer itself owns the O-1..O-10
 * output pipeline (mock: `mockStructurer.ts`; live: M5's
 * `featherlessStructurer.ts`).
 *
 * SECURITY.md M-2 — the Zod `.max()` below rejects a wildly oversized body
 * before `cleanTranscript` runs its regex passes over it; `applyInputGuardrails`
 * still owns the real, tighter I-1 bound (`MAX_TRANSCRIPT_CHARS`) after cleanup.
 */
const bodySchema = z.object({
  transcript: z.string().min(1).max(MAX_TRANSCRIPT_CHARS * 2),
  fixtureId: z.string().min(1).optional(),
});

export async function POST(request: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "Body must be valid JSON." } },
      { status: 400 },
    );
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "Invalid request body." } },
      { status: 400 },
    );
  }

  const guarded = applyInputGuardrails(parsed.data.transcript);
  if (!guarded.ok) {
    return Response.json({ ok: false, error: guarded.error }, { status: 400 });
  }

  try {
    const structurer = getStructurer();
    const result = await structurer.structure({ transcript: guarded.value, fixtureId: parsed.data.fixtureId });

    if (!result.ok) {
      return Response.json({ ok: false, error: result.error }, { status: 422 });
    }
    return Response.json({ ok: true, value: result.value });
  } catch (err) {
    // SECURITY.md M-3/M-4 — an adapter throwing instead of returning a
    // Result must never become a raw framework 500 with a stack trace, and
    // the detail is logged server-side only, never relayed to the client.
    const detail = err instanceof Error ? err.message : "Unexpected structuring error.";
    logEvent("pipeline.structure.err", { detail });
    return Response.json(
      {
        ok: false,
        error: {
          code: "structuring_failed",
          message: "The structuring service is temporarily unavailable. Please try again.",
        },
      },
      { status: 500 },
    );
  }
}
