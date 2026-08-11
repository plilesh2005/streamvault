import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";

import authRoutes from "./routes/auth.js";
import libraryRoutes from "./routes/library.js";
import videoRoutes from "./routes/video.js";
import historyRoutes from "./routes/history.js";

const app = express();

// CORS_ORIGIN can be a single URL or a comma-separated list (e.g. while you
// have both a stable production URL and a Vercel preview URL). Trailing
// slashes are stripped so "https://x.vercel.app/" and "https://x.vercel.app"
// both match - a very common source of "blocked by CORS policy" errors.
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

if (allowedOrigins.length === 0) {
  console.warn(
    "[server] CORS_ORIGIN is not set - no browser origin will be allowed to call this API."
  );
}

app.use(
  cors({
    origin(origin, callback) {
      // allow same-origin/non-browser requests (no Origin header) and any
      // origin in the allow-list
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
        callback(null, true);
      } else {
        console.warn(`[server] blocked CORS request from origin: ${origin}`);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);
app.use(express.json());

app.get("/api/health", (req, res) =>
  res.json({ ok: true, allowedOrigins })
);
app.use("/api/auth", authRoutes);
app.use("/api", libraryRoutes);
app.use("/api", videoRoutes);
app.use("/api", historyRoutes);

const PORT = process.env.PORT || 4000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`[server] listening on :${PORT}`)))
  .catch((err) => {
    console.error("[server] failed to start:", err);
    process.exit(1);
  });
