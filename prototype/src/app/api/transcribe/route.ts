import { z } from "zod";
import { EnvConfigError } from "@/lib/config/env";
import { logEvent } from "@/lib/log";
import { getTranscriber } from "@/lib/providers/factory";
import {
  isUnsupportedUploadType,
  MAX_UPLOAD_BYTES,
  uploadSizeLimitMessage,
  unsupportedUploadTypeMessage,
} from "@/lib/uploadLimits";

/**
 * `POST /api/transcribe` (PLAN.md §4.1/§4.2). Audio bytes travel as a
 * base64 string in the JSON body (kept JSON end-to-end rather than
 * switching to multipart at this boundary) and are decoded server-side
 * before reaching the transcriber, matching the `TranscribeInput` contract
 * in `src/lib/providers/types.ts` (`{ kind: "audio"; bytes: Uint8Array; ... }`).
 *
 * Upload boundary (PLAN.md §10): capped at 25 MB, MIME allowlisted, shared
 * with the client via `@/lib/uploadLimits` (RH-5). In mock mode the bytes
 * are never decoded as audio — see `mockTranscriber.ts`.
 */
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
      if (isUnsupportedUploadType(filename, mimeType)) {
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: unsupportedUploadTypeMessage() } },
          { status: 400 },
        );
      }

      // SECURITY.md M-2 — reject an oversized body BEFORE the expensive
      // base64 decode, on the encoded string length alone.
      if (audioBase64.length > MAX_UPLOAD_BASE64_CHARS) {
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: uploadSizeLimitMessage() } },
          { status: 400 },
        );
      }

      const bytes = Buffer.from(audioBase64, "base64");
      if (bytes.byteLength > MAX_UPLOAD_BYTES) {
        // Exact bound, kept as a defensive second check after decode.
        return Response.json(
          { ok: false, error: { code: "invalid_request", message: uploadSizeLimitMessage() } },
          { status: 400 },
        );
      }

      const transcriber = getTranscriber();
      // RM-11 — thread the client's abort signal through so a live-mode
      // adapter can best-effort cancel an abandoned Speechmatics job rather
      // than billing it to completion for nothing.
      const result = await transcriber.transcribe(
        { kind: "audio", bytes: new Uint8Array(bytes), mimeType, filename },
        { signal: request.signal },
      );
      if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 422 });
      return Response.json({ ok: true, value: result.value });
    }

    const transcriber = getTranscriber();
    const result = await transcriber.transcribe(parsed.data, { signal: request.signal });

    if (!result.ok) {
      return Response.json({ ok: false, error: result.error }, { status: 422 });
    }
    return Response.json({ ok: true, value: result.value });
  } catch (err) {
    // RM-9 — a config error (e.g. LIVE mode with no key) is a setup problem,
    // not a transient outage; the client renders distinct copy for it
    // (`config_error`) instead of the generic "temporarily unavailable"
    // message. SECURITY.md M-3/M-4 — either way this must never become a raw
    // framework 500 with a stack trace, and the detail is logged
    // server-side only, never relayed to the client.
    const detail = err instanceof Error ? err.message : "Unexpected transcription error.";
    logEvent("pipeline.transcribe.err", { detail });
    if (err instanceof EnvConfigError) {
      return Response.json(
        { ok: false, error: { code: "config_error", message: "The server is misconfigured. Contact the app operator." } },
        { status: 500 },
      );
    }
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
