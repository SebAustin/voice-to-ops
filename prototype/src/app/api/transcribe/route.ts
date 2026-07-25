import { z } from "zod";
import { logEvent } from "@/lib/log";
import { getTranscriber } from "@/lib/providers/factory";

/**
 * `POST /api/transcribe` (PLAN.md §4.1/§4.2). Audio bytes travel as a
 * base64 string in the JSON body (kept JSON end-to-end rather than
 * switching to multipart at this boundary) and are decoded server-side
 * before reaching the transcriber, matching the `TranscribeInput` contract
 * in `src/lib/providers/types.ts` (`{ kind: "audio"; bytes: Uint8Array; ... }`).
 *
 * Upload boundary (PLAN.md §10): capped at 25 MB, MIME allowlisted. In mock
 * mode the bytes are never decoded as audio — see `mockTranscriber.ts`.
 */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["audio/mpeg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/m4a", "audio/x-m4a"]);
const ALLOWED_EXTENSIONS = new Set(["mp3", "wav", "mp4", "m4a"]);
/** SECURITY.md M-2 — base64 expands ~4/3 over the raw byte count; 1.37 leaves
 * slack for padding so this pre-decode check never rejects a legitimately
 * under-cap upload while still bounding the decode itself. */
const BASE64_SIZE_ESTIMATE_FACTOR = 1.37;
const MAX_UPLOAD_BASE64_CHARS = MAX_UPLOAD_BYTES * BASE64_SIZE_ESTIMATE_FACTOR;

const bodySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fixture"), fixtureId: z.string().min(1) }),
  z.object({
    kind: z.literal("audio"),
    filename: z.string().min(1),
    mimeType: z.string().min(1),
    audioBase64: z.string().min(1),
  }),
  z.object({ kind: z.literal("resume"), jobId: z.string().min(1) }),
]);

function extensionOf(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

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

  try {
    if (parsed.data.kind === "audio") {
      const { filename, mimeType, audioBase64 } = parsed.data;
      if (!ALLOWED_MIME_TYPES.has(mimeType) || !ALLOWED_EXTENSIONS.has(extensionOf(filename))) {
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: "Unsupported audio type. Allowed: .mp3 .wav .mp4 .m4a." } },
          { status: 400 },
        );
      }

      // SECURITY.md M-2 — reject an oversized body BEFORE the expensive
      // base64 decode, on the encoded string length alone.
      if (audioBase64.length > MAX_UPLOAD_BASE64_CHARS) {
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: `File exceeds the ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB upload limit.` } },
          { status: 400 },
        );
      }

      const bytes = Buffer.from(audioBase64, "base64");
      if (bytes.byteLength > MAX_UPLOAD_BYTES) {
        // Exact bound, kept as a defensive second check after decode.
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: `File exceeds the ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB upload limit.` } },
          { status: 400 },
        );
      }

      const transcriber = getTranscriber();
      const result = await transcriber.transcribe({ kind: "audio", bytes: new Uint8Array(bytes), mimeType, filename });
      if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 422 });
      return Response.json({ ok: true, value: result.value });
    }

    const transcriber = getTranscriber();
    const result = await transcriber.transcribe(parsed.data);

    if (!result.ok) {
      return Response.json({ ok: false, error: result.error }, { status: 422 });
    }
    return Response.json({ ok: true, value: result.value });
  } catch (err) {
    // SECURITY.md M-3/M-4 — an adapter throwing instead of returning a
    // Result must never become a raw framework 500 with a stack trace, and
    // the detail (which may include an upstream URL or status code) is
    // logged server-side only, never relayed to the client.
    const detail = err instanceof Error ? err.message : "Unexpected transcription error.";
    logEvent("pipeline.transcribe.err", { detail });
    return Response.json(
      {
        ok: false,
        error: {
          code: "transcription_failed",
          message: "The transcription service is temporarily unavailable. Please try again.",
        },
      },
      { status: 500 },
    );
  }
}
