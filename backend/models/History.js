import mongoose from "mongoose";

const HistorySchema = new mongoose.Schema(
  {
    video: { type: mongoose.Schema.Types.ObjectId, ref: "Video", required: true, unique: true },
    positionSec: { type: Number, default: 0 },
    durationSec: { type: Number, default: 0 },
    completed: { type: Boolean, default: false }, // true once watched to >95%
    lastWatchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("History", HistorySchema);
