# StreamVault — your personal Hindi streaming platform

A private Netflix-style site: browse your Google Drive folders/videos, custom
player (play/pause, seek, volume, fullscreen, auto-hiding controls), true
adaptive-bitrate streaming, Hindi-only audio pulled automatically out of your
dual-audio files, watch history, resume-where-you-left-off, and simple
recommendations. Dark themed, responsive down to mobile.

## Why it's built this way (read this first)

Your files are dual-audio MKV/MP4 and you want real ABR quality-switching.
Browsers **cannot** reliably let a viewer pick one embedded audio track out of
an MP4/MKV, and Google Drive can't serve multiple resolutions on its own. So
there's a one-time **transcode step**: a worker script pulls each Drive video,
detects the Hindi audio track, and re-encodes it into an **HLS ladder**
(1080p/720p/480p/360p, Hindi audio only) stored on cheap object storage. The
website only ever plays that HLS stream — this is what gives you real
auto-quality switching and guarantees Hindi audio with zero player-side
language logic.

```
Google Drive (raw dual-audio files)
        │  (service account, read-only)
        ▼
  Transcode worker  ──ffmpeg──▶  HLS ladder (Hindi audio only)
        │                              │
        ▼                              ▼
   MongoDB Atlas (metadata)      Cloudflare R2 (video files)
        │                              │
        └───────────► Backend (Render) ◄──────────┘
                              │
                              ▼
                  Frontend (Vercel, Next.js)
```

## Prerequisites

- Node.js 18+ and `ffmpeg`/`ffprobe` installed **locally** (for the transcode
  worker — see note below on where to run it)
- A Google account with your videos in a Drive folder
- Free accounts: [MongoDB Atlas](https://www.mongodb.com/atlas), [Cloudflare
  R2](https://developers.cloudflare.com/r2/), [Render](https://render.com),
  [Vercel](https://vercel.com)

---

## 1. Google Drive access (service account)

1. Go to [Google Cloud Console](https://console.cloud.google.com) → create a
   project → **APIs & Services → Library** → enable **Google Drive API**.
2. **APIs & Services → Credentials → Create Credentials → Service Account**.
   Give it any name (e.g. `streamvault`).
3. Open the service account → **Keys → Add Key → JSON**. Download it — you'll
   need the `client_email` and `private_key` fields.
4. In Google Drive, **share your video folder** with the service account's
   email (the `client_email` value) as **Viewer**.
5. Open that folder in a browser and copy the ID from the URL:
   `drive.google.com/drive/folders/<THIS_PART>` → this is `DRIVE_ROOT_FOLDER_ID`.

## 2. MongoDB Atlas

1. Create a free (M0) cluster.
2. **Database Access** → add a user with a password.
3. **Network Access** → allow `0.0.0.0/0` (or Render's IPs) so Render can connect.
4. Copy the connection string into `MONGODB_URI` in `backend/.env`.

## 3. Cloudflare R2 (stores the transcoded HLS files)

1. Cloudflare dashboard → **R2** → create a bucket, e.g. `streamvault-hls`.
2. **Settings → Public Access** → enable public access (or attach a custom
   domain) and copy the public base URL into `R2_PUBLIC_BASE_URL`.
3. **R2 → Manage API Tokens** → create a token with read/write access to the
   bucket → copy Account ID, Access Key ID, Secret Access Key.

## 4. Backend setup (local first, then deploy)

```bash
cd backend
npm install
cp .env.example .env
# fill in .env: MONGODB_URI, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY,
# DRIVE_ROOT_FOLDER_ID, R2_*, JWT_SECRET, CORS_ORIGIN

# create your login password hash:
node -e "console.log(require('bcryptjs').hashSync('yourpassword', 10))"
# paste the output into APP_PASSWORD_HASH in .env

npm run dev   # starts on http://localhost:4000
```

### Run the transcode worker

**Important:** transcoding is CPU- and time-heavy (minutes per movie). Render's
free web-service tier is not meant for this. Two good options:

- **Run it on your own PC** whenever you add new videos to Drive — simplest,
  free, and you already have ffmpeg-capable hardware.
- **Render Background Worker** (paid tier, has more CPU/time budget) if you
  want it automated/scheduled.

Either way, install ffmpeg (`brew install ffmpeg` / `apt install ffmpeg` /
[ffmpeg.org](https://ffmpeg.org/download.html)), then from `backend/`:

```bash
npm run transcode
```

This scans your Drive folder, skips videos already processed, and for each
new one: detects the Hindi audio track, builds the HLS ladder, uploads to R2,
and writes the record to Mongo with `status: "ready"`.

**Untagged dual-audio files:** if a file's audio tracks aren't labeled with a
language (no `hin`/`hindi` tag or title), the worker can't auto-pick and will
mark that video `status: "failed"` and print the audio stream list it found.
Open that document in MongoDB Atlas, set `selectedAudioIndex` to the correct
stream index yourself, then re-run `npm run transcode`.

## 5. Deploy backend to Render

1. Push the `backend/` folder to a GitHub repo.
2. Render → **New → Web Service** → connect the repo.
3. Build command: `npm install` · Start command: `npm start`.
4. Add all the same variables from `.env` in Render's **Environment** tab.
5. Deploy. Note the URL, e.g. `https://streamvault-api.onrender.com`.

(Run `npm run transcode` from your own machine against this same Mongo/R2 —
it doesn't need to run "on" Render at all.)

## 6. Deploy frontend to Vercel

```bash
cd frontend
npm install
cp .env.local.example .env.local
# set NEXT_PUBLIC_API_BASE=https://streamvault-api.onrender.com/api
npm run dev   # http://localhost:3000 to test locally
```

1. Push `frontend/` to a GitHub repo (or a subfolder of the same repo — set
   Vercel's "Root Directory" to `frontend`).
2. Vercel → **New Project** → import the repo.
3. Add environment variable `NEXT_PUBLIC_API_BASE` pointing at your Render URL.
4. Deploy. Update `CORS_ORIGIN` in Render's backend env to this Vercel URL,
   then redeploy the backend.

## 7. Log in

Visit your Vercel URL → log in with the username/password you set in step 4
→ your library appears once at least one video is `status: "ready"`.

---

## How each requested feature is implemented

| Feature | Where |
|---|---|
| Custom player: play/pause, seek, volume, fullscreen | `frontend/components/VideoPlayer.jsx` |
| Controls auto-hide during playback | same file, `wakeControls()` |
| Auto quality (real ABR) | HLS ladder from the transcode worker + `hls.js` |
| Hindi-only audio | `transcode/worker.js` → `pickHindiAudioIndex()`, baked into the HLS output so the player never has to choose |
| Home page of folders/videos from Drive | `services/googleDrive.js` (`listDriveTree`) + `routes/library.js` |
| Watch history tab | `models/History.js`, `routes/history.js`, `pages/history.js` |
| "Left off here" resume | `positionSec` saved every 10s, shown as `Continue Watching` row and reloaded on open |
| Recommendations | `routes/library.js` → `/recommended` (tag/folder similarity — swap in something smarter later if you want) |
| Dark theme + mobile layout | `frontend/styles/globals.css`, responsive `Row`/`VideoPlayer` |

## Extending later

- **Thumbnails:** the worker currently leaves `thumbnailUrl` empty — add an
  ffmpeg frame-grab (`ffmpeg -ss 00:00:10 -i input -frames:v 1 thumb.jpg`) and
  upload it to R2 alongside the HLS files.
- **Better recommendations:** populate `Video.tags` (genre, actors, etc.) by
  hand or by parsing folder names, and the existing `/recommended` route will
  use them automatically.
- **Multiple viewers:** the auth is single-user by design (personal site). To
  support more than one person, swap the single `APP_USERNAME`/`APP_PASSWORD_HASH`
  for a real `User` model and scope `History` documents by user id.
