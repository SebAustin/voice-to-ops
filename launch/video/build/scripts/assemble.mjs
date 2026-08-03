#!/usr/bin/env node
// Final assembly: title card -> screen recording -> outro card, narration
// muxed in at the offsets captured by capture.mjs (ground truth, not
// planned estimates). Produces launch/video/voice-to-ops-rehearsal.mp4
// (1080p, H.264 + AAC).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(__dirname, "..", "..");
const BUILD_DIR = path.join(VIDEO_ROOT, "build");
const CARDS_DIR = path.join(BUILD_DIR, "cards");
const NARRATION_DIR = path.join(BUILD_DIR, "narration");
const CAPTURE_DIR = path.join(BUILD_DIR, "capture");
const FINAL_DIR = path.join(BUILD_DIR, "final");
const OUTPUT_PATH = path.join(VIDEO_ROOT, "voice-to-ops-rehearsal.mp4");

const FPS = 25;
const WIDTH = 1920;
const HEIGHT = 1080;
const FADE_SECONDS = 0.5;
const TITLE_DURATION = 4.5;
const OUTRO_DURATION = 6.0;
const CAPTURE_TAIL_PAD = 1.0; // small hold after the last beat's action before cutting to outro

async function ffmpeg(args, label) {
  console.log(`[assemble] ffmpeg ${label}`);
  await run("ffmpeg", ["-y", ...args]);
}

async function ffprobeDurationSeconds(filePath) {
  const { stdout } = await run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath,
  ]);
  return Number.parseFloat(stdout.trim());
}

async function makeCardClip(name, durationSeconds) {
  const pngPath = path.join(CARDS_DIR, `${name}.png`);
  const outPath = path.join(FINAL_DIR, `${name}.mp4`);
  const fadeOutStart = (durationSeconds - FADE_SECONDS).toFixed(3);
  await ffmpeg(
    [
      "-loop",
      "1",
      "-i",
      pngPath,
      "-t",
      String(durationSeconds),
      "-vf",
      `fade=t=in:st=0:d=${FADE_SECONDS},fade=t=out:st=${fadeOutStart}:d=${FADE_SECONDS},format=yuv420p`,
      "-r",
      String(FPS),
      "-s",
      `${WIDTH}x${HEIGHT}`,
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      outPath,
    ],
    `(${name} card, ${durationSeconds}s)`,
  );
  return outPath;
}

async function makeCaptureClip(recordingPath, trimmedDuration) {
  const outPath = path.join(FINAL_DIR, "capture.mp4");
  await ffmpeg(
    [
      "-i",
      recordingPath,
      "-t",
      String(trimmedDuration),
      "-vf",
      `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
      "-r",
      String(FPS),
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      outPath,
    ],
    `(trim + transcode screen capture to ${trimmedDuration}s)`,
  );
  return outPath;
}

async function concatVideos(clipPaths, outPath) {
  const listPath = path.join(FINAL_DIR, "concat-list.txt");
  const { writeFile } = await import("node:fs/promises");
  await writeFile(listPath, clipPaths.map((p) => `file '${p}'`).join("\n") + "\n");
  await ffmpeg(
    ["-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", outPath],
    "(concat title + capture + outro)",
  );
}

async function buildNarrationTrack(narrationOffsetsSeconds, titleOffsetSeconds, totalDurationSeconds, outPath) {
  const durations = JSON.parse(await readFile(path.join(NARRATION_DIR, "durations.json"), "utf8"));
  const ids = durations.map((d) => d.id);

  const inputs = [];
  ids.forEach((id) => {
    inputs.push("-i", path.join(NARRATION_DIR, `${id}.wav`));
  });

  const delayFilters = ids
    .map((id, i) => {
      const delayMs = Math.round((titleOffsetSeconds + narrationOffsetsSeconds[id]) * 1000);
      return `[${i}:a]adelay=${delayMs}|${delayMs}[a${i}]`;
    })
    .join(";");
  const mixInputs = ids.map((_, i) => `[a${i}]`).join("");
  const filterComplex = `${delayFilters};${mixInputs}amix=inputs=${ids.length}:normalize=0:dropout_transition=0,apad,atrim=0:${totalDurationSeconds}[aout]`;

  await ffmpeg(
    [...inputs, "-filter_complex", filterComplex, "-map", "[aout]", "-c:a", "pcm_s16le", "-ar", "48000", outPath],
    "(mix narration onto the full-length timeline)",
  );
}

async function muxFinal(videoPath, audioPath, outPath) {
  await ffmpeg(
    [
      "-i",
      videoPath,
      "-i",
      audioPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      outPath,
    ],
    "(mux video + narration -> final mp4)",
  );
}

async function main() {
  await mkdir(FINAL_DIR, { recursive: true });

  const timings = JSON.parse(await readFile(path.join(CAPTURE_DIR, "timings.json"), "utf8"));
  const captureTrimmedDuration = Number((timings.captureEndSeconds + CAPTURE_TAIL_PAD).toFixed(3));

  console.log("[assemble] rendering title/outro card clips");
  const titlePath = await makeCardClip("title", TITLE_DURATION);
  const outroPath = await makeCardClip("outro", OUTRO_DURATION);

  console.log("[assemble] trimming + transcoding screen capture");
  const capturePath = await makeCaptureClip(timings.recording, captureTrimmedDuration);

  console.log("[assemble] concatenating video track");
  const baseVideoPath = path.join(FINAL_DIR, "base-video.mp4");
  await concatVideos([titlePath, capturePath, outroPath], baseVideoPath);

  const totalDuration = await ffprobeDurationSeconds(baseVideoPath);
  console.log(`[assemble] concatenated video duration: ${totalDuration.toFixed(3)}s`);

  console.log("[assemble] building narration audio track at recorded offsets");
  const audioPath = path.join(FINAL_DIR, "narration-track.wav");
  await buildNarrationTrack(timings.narrationOffsetsSeconds, TITLE_DURATION, totalDuration, audioPath);

  console.log("[assemble] muxing final output");
  await muxFinal(baseVideoPath, audioPath, OUTPUT_PATH);

  const finalStat = await stat(OUTPUT_PATH);
  console.log(`[assemble] wrote ${OUTPUT_PATH} (${(finalStat.size / 1024 / 1024).toFixed(2)} MiB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
