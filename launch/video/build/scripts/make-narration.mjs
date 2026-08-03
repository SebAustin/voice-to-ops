#!/usr/bin/env node
// Generates one AIFF (via macOS `say`) + one AAC (via ffmpeg) per narration
// beat, then probes each for duration. Writes build/narration/durations.json
// so the capture script and the assembly script can both read the same
// ground-truth timings (deterministic, resumable — reruns are skipped if the
// output already exists and is non-empty, per the "don't regenerate
// completed shots" pipeline practice).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BEATS, VOICE } from "./narration-manifest.mjs";

const run = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = path.resolve(__dirname, "..", "..");
const NARRATION_DIR = path.join(VIDEO_ROOT, "build", "narration");

async function exists(filePath) {
  try {
    const s = await stat(filePath);
    return s.size > 0;
  } catch {
    return false;
  }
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

async function synthesizeBeat(beat) {
  const aiffPath = path.join(NARRATION_DIR, `${beat.id}.aiff`);
  const wavPath = path.join(NARRATION_DIR, `${beat.id}.wav`);

  if (!(await exists(aiffPath))) {
    console.log(`[narration] say -v ${VOICE} -> ${beat.id}.aiff`);
    await run("say", ["-v", VOICE, "-o", aiffPath, beat.text]);
  } else {
    console.log(`[narration] skip (exists) ${beat.id}.aiff`);
  }

  if (!(await exists(wavPath))) {
    console.log(`[narration] ffmpeg -> ${beat.id}.wav (48kHz mono PCM, for mixing)`);
    await run("ffmpeg", [
      "-y",
      "-i",
      aiffPath,
      "-ar",
      "48000",
      "-ac",
      "1",
      "-sample_fmt",
      "s16",
      wavPath,
    ]);
  } else {
    console.log(`[narration] skip (exists) ${beat.id}.wav`);
  }

  const durationSeconds = await ffprobeDurationSeconds(wavPath);
  return { id: beat.id, text: beat.text, durationSeconds };
}

async function main() {
  await mkdir(NARRATION_DIR, { recursive: true });
  const results = [];
  for (const beat of BEATS) {
    results.push(await synthesizeBeat(beat));
  }
  const manifestPath = path.join(NARRATION_DIR, "durations.json");
  await writeFile(manifestPath, JSON.stringify(results, null, 2) + "\n");
  console.log(`[narration] wrote ${manifestPath}`);
  for (const r of results) {
    console.log(`  ${r.id}: ${r.durationSeconds.toFixed(2)}s`);
  }
  const total = results.reduce((sum, r) => sum + r.durationSeconds, 0);
  console.log(`[narration] total spoken duration: ${total.toFixed(2)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
