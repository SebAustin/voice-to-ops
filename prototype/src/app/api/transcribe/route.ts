import { z } from "zod";
import { getTranscriber } from "@/lib/providers/factory";

/**
 * `POST /api/transcribe` (PLAN.md §4.1). Mock-mode simplification: real
 * audio bytes are never meaningfully transcribed pre-window (no
 * Speechmatics key exists — C-2), so the client sends filename/MIME
 * metadata only; the mock adapter maps a filename to a fixture transcript.
 * The live adapter (M5) will need real multipart/binary upload — this
 * contract is not yet that adapter's.
 */
const bodySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fixture"), fixtureId: z.string().min(1) }),
  z.object({ kind: z.literal("audio"), filename: z.string().min(1), mimeType: z.string().min(1) }),
  z.object({ kind: z.literal("resume"), jobId: z.string().min(1) }),
]);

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
      { ok: false, error: { code: "invalid_request", message: "Invalid request body.", issues: parsed.error.issues.map((i) => i.message) } },
      { status: 400 },
    );
  }

  const transcriber = getTranscriber();
  const result = await transcriber.transcribe(parsed.data);

  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: 422 });
  }
  return Response.json({ ok: true, value: result.value });
}
