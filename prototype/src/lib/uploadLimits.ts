/**
 * RH-5 (reviews/2026-07-26-full-review.md) — the single source of truth for
 * the audio-upload boundary (PLAN.md §10), imported by both
 * `src/app/api/transcribe/route.ts` (the real, enforced boundary) and the
 * client (`useCapturePipeline.ts`, an early UX guard). Before this fix, the
 * limits were declared independently in the route only: the browser would
 * happily base64-encode an entire oversized file (e.g. a 400 MB `.wav` —
 * ~2 GB once base64-encoded) before the server ever got a chance to reject
 * it, risking an in-tab OOM. The client-side check below runs on `file.size`
 * before any file bytes are read.
 */

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
]);

export const ALLOWED_UPLOAD_EXTENSIONS = new Set(["mp3", "wav", "mp4", "m4a"]);

export function extensionOf(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

export function uploadSizeLimitMessage(): string {
  return `File exceeds the ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB upload limit.`;
}

export function unsupportedUploadTypeMessage(): string {
  return "Unsupported audio type. Allowed: .mp3 .wav .mp4 .m4a.";
}

/**
 * True when `filename`/`mimeType` fail the same allowlist predicate the
 * route enforces (`!ALLOWED_MIME_TYPES.has(mimeType) || !ALLOWED_EXTENSIONS.has(extensionOf(filename))`).
 */
export function isUnsupportedUploadType(filename: string, mimeType: string): boolean {
  return !ALLOWED_UPLOAD_MIME_TYPES.has(mimeType) || !ALLOWED_UPLOAD_EXTENSIONS.has(extensionOf(filename));
}
