import { google } from "googleapis";

function getAuth() {
  return new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
}

export function getDrive() {
  return google.drive({ version: "v3", auth: getAuth() });
}

const FOLDER_MIME = "application/vnd.google-apps.folder";
const VIDEO_MIMES = ["video/mp4", "video/x-matroska", "video/webm", "video/quicktime"];

// Recursively walks the shared root folder and returns a flat list of
// { id, name, mimeType, parentPath } for every video file found, plus the folder tree.
export async function listDriveTree(rootFolderId, drive = getDrive()) {
  const files = [];
  const folders = [{ id: rootFolderId, name: "root", path: "" }];

  async function walk(folderId, path) {
    let pageToken;
    do {
      const res = await drive.files.list({
        q: `'${folderId}' in parents and trashed = false`,
        fields: "nextPageToken, files(id, name, mimeType, size, videoMediaMetadata)",
        pageSize: 200,
        pageToken,
      });
      for (const f of res.data.files) {
        if (f.mimeType === FOLDER_MIME) {
          const childPath = path ? `${path}/${f.name}` : f.name;
          folders.push({ id: f.id, name: f.name, path: childPath });
          await walk(f.id, childPath);
        } else if (VIDEO_MIMES.includes(f.mimeType)) {
          files.push({
            id: f.id,
            name: f.name,
            mimeType: f.mimeType,
            size: f.size,
            durationSec: f.videoMediaMetadata
              ? Math.round(Number(f.videoMediaMetadata.durationMillis) / 1000)
              : 0,
            folderPath: path,
            folderId,
          });
        }
      }
      pageToken = res.data.nextPageToken;
    } while (pageToken);
  }

  await walk(rootFolderId, "");
  return { files, folders };
}

// Streams the raw bytes of a Drive file (used by the transcode worker, NOT by the
// browser player directly - the browser only ever talks to R2/HLS).
export async function downloadDriveFile(fileId, drive = getDrive()) {
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" }
  );
  return res.data; // a readable stream
}
