import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";
import path from "path";

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const CONTENT_TYPES = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".m4s": "video/iso.segment",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

// Uploads every file inside localDir to R2 under keyPrefix, preserving structure.
// Returns the public URL of the master playlist (or whatever file you point at).
export async function uploadDirToR2(localDir, keyPrefix) {
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(localDir, entry.name);
    if (entry.isDirectory()) {
      await uploadDirToR2(fullPath, `${keyPrefix}/${entry.name}`);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      await s3.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET,
          Key: `${keyPrefix}/${entry.name}`,
          Body: fs.readFileSync(fullPath),
          ContentType: CONTENT_TYPES[ext] || "application/octet-stream",
        })
      );
    }
  }
  return `${process.env.R2_PUBLIC_BASE_URL}/${keyPrefix}/master.m3u8`;
}
