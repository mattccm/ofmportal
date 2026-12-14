import { db } from "@/lib/db";
import { getObjectBytes, uploadToStorage } from "@/lib/storage";

/**
 * Small preview copies of photos.
 *
 * A photo's preview used to be the original file (often 2-4 MB from a phone),
 * so a page of previews loaded tens of megabytes and some never finished on
 * a phone. Each photo now gets a JPEG copy at most PHOTO_PREVIEW_SIZE px on
 * its long side (about 100-200 KB), stored as the upload's thumbnailKey, the
 * same field a video's poster frame uses. Opening a photo still loads the
 * original.
 *
 * Made right after an upload completes (upload-finalize), and for older
 * photos by the photo-previews cron.
 */

/** Long side in px: sharp in a phone grid and on the review stage */
export const PHOTO_PREVIEW_SIZE = 960;
/** Bigger originals keep showing the original rather than be read into memory */
const MAX_SOURCE_BYTES = 60 * 1024 * 1024;
/** Attempts before a photo is left showing its original (a format sharp can't read, say) */
export const MAX_PREVIEW_TRIES = 3;

export function isPhoto(fileType: string): boolean {
  // SVG is never rendered from creator uploads (it can carry scripts)
  return fileType.startsWith("image/") && fileType !== "image/svg+xml";
}

/** Same naming as a video's poster frame */
export function previewKeyFor(storageKey: string): string {
  return `${storageKey.replace(/\.[^.]+$/, "")}_thumb.jpg`;
}

type Outcome = "made" | "skipped" | "failed";

/** Make one photo's preview copy. Safe to call twice: the second call skips. */
export async function makePhotoPreview(uploadId: string): Promise<Outcome> {
  const upload = await db.upload.findUnique({
    where: { id: uploadId },
    select: { id: true, storageKey: true, fileType: true, fileSize: true, thumbnailKey: true, uploadStatus: true, metadata: true },
  });
  if (!upload || upload.thumbnailKey || upload.uploadStatus !== "COMPLETED" || !isPhoto(upload.fileType)) return "skipped";

  const metadata = (upload.metadata && typeof upload.metadata === "object" && !Array.isArray(upload.metadata) ? upload.metadata : {}) as Record<string, unknown>;
  const tries = typeof metadata.previewTries === "number" ? metadata.previewTries : 0;
  if (tries >= MAX_PREVIEW_TRIES) return "skipped";

  const giveUp = async (reason: string, nextTries = tries + 1) => {
    console.warn(`[PhotoPreview] ${upload.id}: ${reason}`);
    await db.upload
      .update({ where: { id: upload.id }, data: { metadata: { ...metadata, previewTries: nextTries } } })
      .catch(() => {});
    return "failed" as const;
  };

  if (Number(upload.fileSize) > MAX_SOURCE_BYTES) {
    return giveUp("original too large for a preview copy", MAX_PREVIEW_TRIES);
  }

  try {
    // Loaded here, not at the top: upload-finalize imports this file, and a
    // resizer that failed to load must never stop an upload from completing
    const { default: sharp } = await import("sharp");
    const original = await getObjectBytes(upload.storageKey);
    const jpeg = await sharp(original, { failOn: "none" })
      .rotate() // phone photos store their orientation in EXIF
      .resize({ width: PHOTO_PREVIEW_SIZE, height: PHOTO_PREVIEW_SIZE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 76, mozjpeg: true })
      .toBuffer();

    const key = previewKeyFor(upload.storageKey);
    await uploadToStorage(key, jpeg, "image/jpeg");
    await db.upload.updateMany({
      where: { id: upload.id, thumbnailKey: null },
      data: { thumbnailKey: key, thumbnailUrl: null },
    });
    return "made";
  } catch (error) {
    return giveUp(error instanceof Error ? error.message : String(error));
  }
}

/**
 * Photos still without a preview copy, newest first (the ones people are
 * looking at). Skips photos that failed MAX_PREVIEW_TRIES times.
 */
export async function photosWithoutPreview(limit: number): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Upload"
    WHERE "thumbnailKey" IS NULL
      AND "uploadStatus" = 'COMPLETED'
      AND "fileType" LIKE 'image/%'
      AND "fileType" <> 'image/svg+xml'
      AND COALESCE((metadata->>'previewTries')::int, 0) < ${MAX_PREVIEW_TRIES}
    ORDER BY "createdAt" DESC
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}
