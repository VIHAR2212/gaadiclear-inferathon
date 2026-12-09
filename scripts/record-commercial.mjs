#!/usr/bin/env node
/**
 * Automated 1920x1080 Headless Commercial Capture Script for GaadiClear
 *
 * Launches Playwright Chromium with `--autoplay-policy=no-user-gesture-required`,
 * captures `http://localhost:3000/commercial?clean=1&bg=1` for 117 seconds at 1920x1080,
 * and encodes a clean H.264/AAC master to `public/gaadiclear-raw.mp4` via ffmpeg.
 *
 * Usage:
 *   node scripts/record-commercial.mjs
 *
 * Optional env vars:
 *   COMMERCIAL_URL=http://localhost:3000/commercial?clean=1&bg=1
 *   RECORD_SECONDS=117
 *   OUTPUT_PATH=public/gaadiclear-raw.mp4
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

const TARGET_URL =
  process.env.COMMERCIAL_URL || "http://localhost:3000/commercial?clean=1&bg=1";
const RECORD_SECONDS = Number.parseInt(process.env.RECORD_SECONDS || "117", 10);
const OUTPUT_PATH = path.resolve(
  process.cwd(),
  process.env.OUTPUT_PATH || "public/gaadiclear-raw.mp4"
);
const VIEWPORT = { width: 1920, height: 1080 };

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    console.error(
      "[record-commercial] Playwright is not installed in node_modules. Install it with: npm install -D playwright && npx playwright install chromium"
    );
    process.exit(1);
  }
}

function encodeToMp4(webmPath, outputPath, durationSec) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  // Headless Chromium recordVideo captures video-only WebM.
  // Synthesize the matching whisper-quiet warm 320Hz low-passed ambient chord bed (~ -22dB)
  // with 1.5s fade-in and 1.5s fade-out so the MP4 master matches `/commercial?clean=1&bg=1`.
  const fadeOutStart = Math.max(2, durationSec - 1.5);
  const ambientFilter = [
    `aevalsrc=0.045*(sin(2*PI*130.81*t)+0.75*sin(2*PI*196.00*t)+0.65*sin(2*PI*246.94*t)+0.55*sin(2*PI*293.66*t)):s=48000:d=${durationSec}`,
    "lowpass=f=320",
    "volume=0.22",
    "afade=t=in:st=0:d=1.5",
    `afade=t=out:st=${fadeOutStart}:d=1.5`,
  ].join(",");

  const ffmpegArgs = [
    "-y",
    "-i",
    webmPath,
    "-f",
    "lavfi",
    "-i",
    ambientFilter,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "60",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-shortest",
    "-movflags",
    "+faststart",
    outputPath,
  ];

  const result = spawnSync("ffmpeg", ffmpegArgs, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(
      `ffmpeg exited with status ${result.status ?? "unknown"} while encoding ${outputPath}`
    );
  }
}

async function main() {
  const { chromium } = await loadPlaywright();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gaadiclear-commercial-"));
  let browser = null;

  console.log(`[record-commercial] Launching headless Chromium (${VIEWPORT.width}x${VIEWPORT.height})...`);
  console.log(`[record-commercial] Target URL: ${TARGET_URL}`);
  console.log(`[record-commercial] Duration: ${RECORD_SECONDS}s -> ${OUTPUT_PATH}`);

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--autoplay-policy=no-user-gesture-required",
        "--disable-dev-shm-usage",
        "--no-sandbox",
      ],
    });

    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      recordVideo: {
        dir: tempDir,
        size: VIEWPORT,
      },
    });

    const page = await context.newPage();
    await page.goto(TARGET_URL, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForSelector('[data-testid="commercial-stage"]', { timeout: 15_000 });

    console.log(`[record-commercial] Recording 6-act keynote commercial for ${RECORD_SECONDS}s...`);
    await page.waitForTimeout(RECORD_SECONDS * 1000);

    const video = page.video();
    await context.close();

    if (!video) {
      throw new Error("Playwright did not produce a recorded video stream.");
    }

    const webmPath = await video.path();
    console.log(`[record-commercial] Encoding MP4 master with ffmpeg...`);
    encodeToMp4(webmPath, OUTPUT_PATH, RECORD_SECONDS);
    console.log(`[record-commercial] Saved clean commercial master to ${OUTPUT_PATH}`);
  } finally {
    if (browser) {
      await browser.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[record-commercial] Failed:", err);
  process.exit(1);
});
