import { z } from "zod";
import { applyInputGuardrails } from "@/lib/report/guardrailsInput";
import { getStructurer } from "@/lib/providers/factory";

/**
 * `POST /api/structure` (PLAN.md §4.1/§4.4). Runs I-1..I-6 on the transcript
 * before calling the structurer; the structurer itself owns the O-1..O-10
 * output pipeline (mock: `mockStructurer.ts`; live: M5's
 * `featherlessStructurer.ts`).
 */
const bodySchema = z.object({
  transcript: z.string().min(1),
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

  const structurer = getStructurer();
  const result = await structurer.structure({ transcript: guarded.value, fixtureId: parsed.data.fixtureId });

  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: 422 });
  }
  return Response.json({ ok: true, value: result.value });
}
