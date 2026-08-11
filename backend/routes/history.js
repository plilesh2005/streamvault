import { Router } from "express";
import History from "../models/History.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

// Called every ~10s from the player, and on pause/unmount, to persist progress
router.post("/history/:videoId", async (req, res) => {
  const { positionSec, durationSec } = req.body;
  const completed = durationSec > 0 && positionSec / durationSec > 0.95;

  const doc = await History.findOneAndUpdate(
    { video: req.params.videoId },
    { positionSec, durationSec, completed, lastWatchedAt: new Date() },
    { upsert: true, new: true }
  );
  res.json(doc);
});

// History tab: everything watched, most recent first
router.get("/history", async (req, res) => {
  const rows = await History.find().sort({ lastWatchedAt: -1 }).populate("video").lean();
  res.json(rows.filter((r) => r.video));
});

export default router;
