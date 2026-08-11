import { Router } from "express";
import Video from "../models/Video.js";
import History from "../models/History.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

// Full folder/video tree for the home page grid
router.get("/library", async (req, res) => {
  const videos = await Video.find({ status: "ready" }).sort({ createdAt: -1 }).lean();

  const byFolder = {};
  for (const v of videos) {
    const key = v.folderPath || "Unsorted";
    (byFolder[key] ||= []).push(v);
  }
  res.json({ folders: byFolder });
});

// "Continue Watching" row - resumes where you left off
router.get("/continue-watching", async (req, res) => {
  const rows = await History.find({ completed: false, positionSec: { $gt: 5 } })
    .sort({ lastWatchedAt: -1 })
    .limit(20)
    .populate("video")
    .lean();

  res.json(
    rows
      .filter((r) => r.video)
      .map((r) => ({
        video: r.video,
        positionSec: r.positionSec,
        percent: r.durationSec ? Math.round((r.positionSec / r.durationSec) * 100) : 0,
      }))
  );
});

// Naive "because you watched" recommendations: shares tags or folder with
// recently-watched videos, excludes anything already finished.
router.get("/recommended", async (req, res) => {
  const recentHistory = await History.find().sort({ lastWatchedAt: -1 }).limit(10).populate("video").lean();
  const seedTags = new Set();
  const seedFolders = new Set();
  const watchedIds = new Set();

  for (const h of recentHistory) {
    if (!h.video) continue;
    watchedIds.add(String(h.video._id));
    h.video.tags?.forEach((t) => seedTags.add(t));
    seedFolders.add(h.video.folderPath);
  }

  const candidates = await Video.find({
    status: "ready",
    _id: { $nin: [...watchedIds] },
    $or: [{ tags: { $in: [...seedTags] } }, { folderPath: { $in: [...seedFolders] } }],
  })
    .limit(20)
    .lean();

  res.json(candidates);
});

export default router;
