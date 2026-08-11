import { Router } from "express";
import Video from "../models/Video.js";
import History from "../models/History.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/video/:id", async (req, res) => {
  const video = await Video.findById(req.params.id).lean();
  if (!video) return res.status(404).json({ error: "Not found" });

  const history = await History.findOne({ video: video._id }).lean();
  res.json({ video, resumeAt: history?.positionSec || 0 });
});

export default router;
