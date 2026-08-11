// Usage:  node transcode/worker.js
// Requires ffmpeg + ffprobe installed on the machine running this (NOT the Render
// web service - see README for why this should run separately, e.g. on your own
// PC or a Render "Background Worker" / cron job with enough CPU).
import "dotenv/config";
import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import ffmpeg from "fluent-ffmpeg";

import { connectDB } from "../config/db.js";
import { listDriveTree, downloadDriveFile, getDrive } from "../services/googleDrive.js";
import { uploadDirToR2 } from "../services/storage.js";
import Video from "../models/Video.js";

const execFileAsync = promisify(execFile);

// Resolutions to generate. Trim this list down if your CPU/time budget is tight.
const RENDITIONS = [
  { name: "1080p", height: 1080, videoBitrate: "5000k", audioBitrate: "192k" },
  { name: "720p", height: 720, videoBitrate: "2800k", audioBitrate: "160k" },
  { name: "480p", height: 480, videoBitrate: "1400k", audioBitrate: "128k" },
  { name: "360p", height: 360, videoBitrate: "800k", audioBitrate: "96k" },
];

// Language tags that count as "Hindi" when found on an audio stream.
const HINDI_TAGS = ["hin", "hi", "hindi"];

async function probeAudioStreams(filePath) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error",
    "-select_streams", "a",
    "-show_entries", "stream=index:stream_tags=language,title",
    "-of", "json",
    filePath,
  ]);
  const data = JSON.parse(stdout);
  return (data.streams || []).map((s) => ({
    index: s.index,
    language: s.tags?.language?.toLowerCase() || "",
    title: s.tags?.title || "",
  }));
}

function pickHindiAudioIndex(streams) {
  const byTag = streams.find((s) => HINDI_TAGS.includes(s.language));
  if (byTag) return byTag.index;

  const byTitle = streams.find((s) => /hindi/i.test(s.title));
  if (byTitle) return byTitle.index;

  return null; // not found - needs manual mapping, see README "Untagged dual-audio files"
}

async function downloadToTemp(fileId, name) {
  const tmpPath = path.join(os.tmpdir(), `${fileId}-${name}`);
  const drive = getDrive();
  const stream = await downloadDriveFile(fileId, drive);
  await new Promise((resolve, reject) => {
    const dest = fs.createWriteStream(tmpPath);
    stream.pipe(dest);
    stream.on("error", reject);
    dest.on("finish", resolve);
    dest.on("error", reject);
  });
  return tmpPath;
}

// Builds an HLS ABR ladder that mixes down ONLY the chosen audio stream index
// into every variant, so the player never has to expose a language switcher.
function buildHlsLadder(inputPath, audioStreamIndex, outDir) {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(inputPath);

    RENDITIONS.forEach((r) => {
      cmd
        .output(path.join(outDir, `${r.name}.m3u8`))
        .videoCodec("libx264")
        .audioCodec("aac")
        .audioBitrate(r.audioBitrate)
        .videoBitrate(r.videoBitrate)
        .outputOptions([
          `-map 0:v:0`,
          `-map 0:a:${audioStreamIndex}`,
          `-vf scale=-2:${r.height}`,
          `-preset veryfast`,
          `-sc_threshold 0`,
          `-g 48`,
          `-keyint_min 48`,
          `-hls_time 6`,
          `-hls_playlist_type vod`,
          `-hls_segment_filename`, path.join(outDir, `${r.name}_%03d.ts`),
        ]);
    });

    cmd
      .on("error", reject)
      .on("end", () => resolve())
      .run();
  });
}

function writeMasterPlaylist(outDir) {
  const bandwidthFor = { "1080p": 5300000, "720p": 3000000, "480p": 1500000, "360p": 900000 };
  const resFor = { "1080p": "1920x1080", "720p": "1280x720", "480p": "854x480", "360p": "640x360" };

  const lines = ["#EXTM3U", "#EXT-X-VERSION:3"];
  for (const r of RENDITIONS) {
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidthFor[r.name]},RESOLUTION=${resFor[r.name]}`
    );
    lines.push(`${r.name}.m3u8`);
  }
  fs.writeFileSync(path.join(outDir, "master.m3u8"), lines.join("\n"));
}

async function processFile(file) {
  console.log(`\n[worker] processing "${file.name}"`);
  const existing = await Video.findOne({ driveFileId: file.id });
  if (existing?.status === "ready") {
    console.log("  already transcoded, skipping");
    return;
  }

  const localPath = await downloadToTemp(file.id, file.name);
  const streams = await probeAudioStreams(localPath);
  const hindiIndex = pickHindiAudioIndex(streams);

  const doc = await Video.findOneAndUpdate(
    { driveFileId: file.id },
    {
      driveFileId: file.id,
      title: file.name.replace(/\.[^/.]+$/, ""),
      folderPath: file.folderPath,
      folderId: file.folderId,
      durationSec: file.durationSec,
      audioLanguagesFound: streams,
      status: hindiIndex === null ? "failed" : "transcoding",
    },
    { upsert: true, new: true }
  );

  if (hindiIndex === null) {
    console.warn(
      `  ⚠ could not auto-detect a Hindi audio track for "${file.name}".\n` +
        `    Found streams: ${JSON.stringify(streams)}\n` +
        `    Set Video.selectedAudioIndex manually in Mongo, then re-run.`
    );
    fs.unlinkSync(localPath);
    return;
  }

  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "hls-"));
  await buildHlsLadder(localPath, hindiIndex, outDir);
  writeMasterPlaylist(outDir);

  const keyPrefix = `videos/${doc._id}`;
  const masterUrl = await uploadDirToR2(outDir, keyPrefix);

  doc.hlsMasterUrl = masterUrl;
  doc.selectedAudioIndex = hindiIndex;
  doc.status = "ready";
  await doc.save();

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.unlinkSync(localPath);
  console.log(`  ✔ ready -> ${masterUrl}`);
}

async function main() {
  await connectDB();
  const { files } = await listDriveTree(process.env.DRIVE_ROOT_FOLDER_ID);
  console.log(`[worker] found ${files.length} video file(s) in Drive`);

  for (const file of files) {
    try {
      await processFile(file);
    } catch (err) {
      console.error(`  ✖ failed on "${file.name}":`, err.message);
      await Video.findOneAndUpdate({ driveFileId: file.id }, { status: "failed" }, { upsert: true });
    }
  }

  console.log("\n[worker] done");
  process.exit(0);
}

main();
