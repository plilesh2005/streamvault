import mongoose from "mongoose";

const VideoSchema = new mongoose.Schema(
  {
    driveFileId: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    folderPath: { type: String, default: "" }, // e.g. "Movies/Action"
    folderId: { type: String, default: "" },
    durationSec: { type: Number, default: 0 },
    thumbnailUrl: { type: String, default: "" },
    // HLS master playlist for the Hindi-only, multi-bitrate rendition
    hlsMasterUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "transcoding", "ready", "failed"],
      default: "pending",
    },
    audioLanguagesFound: [{ index: Number, language: String }],
    selectedAudioIndex: { type: Number, default: null },
    tags: [{ type: String }], // used for "recommended" similarity
  },
  { timestamps: true }
);

VideoSchema.index({ folderPath: 1 });
VideoSchema.index({ tags: 1 });

export default mongoose.model("Video", VideoSchema);
