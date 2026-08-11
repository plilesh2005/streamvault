// Inserts one fake "ready" video using a public HLS test stream, so you can
// click around the UI and test the player before wiring up real Drive videos.
//
// Usage:  node scripts/seedTestVideo.js
import "dotenv/config";
import { connectDB } from "../config/db.js";
import Video from "../models/Video.js";

async function main() {
  await connectDB();

  await Video.findOneAndUpdate(
    { driveFileId: "TEST-VIDEO-1" },
    {
      driveFileId: "TEST-VIDEO-1",
      title: "Test Clip (sample HLS stream)",
      folderPath: "Test",
      folderId: "test-folder",
      durationSec: 634,
      hlsMasterUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      status: "ready",
      selectedAudioIndex: 0,
      tags: ["test"],
    },
    { upsert: true, new: true }
  );

  console.log("Seeded a test video. It should now show up on the home page.");
  process.exit(0);
}

main();
