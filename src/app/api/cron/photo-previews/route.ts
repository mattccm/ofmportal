import { NextRequest, NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/cron-auth";
import { runCron } from "@/lib/cron";
import { makePhotoPreview, photosWithoutPreview } from "@/lib/photo-preview";

/**
 * Cron: small preview copies for photos uploaded before previews were made
 * at upload time (src/lib/photo-preview.ts), newest first.
 *
 * Runs every 5 minutes, a few photos at a time, and stops well inside the
 * function's time limit. Once every photo has one, a run is a single query.
 */

const BATCH = 120;
const AT_ONCE = 3; // each holds a decoded photo in memory
const TIME_BUDGET_MS = 45_000;

export async function GET(req: NextRequest) {
  if (!verifyCronAuth(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return runCron("photo-previews", async () => {
    const started = Date.now();
    const queue = await photosWithoutPreview(BATCH);
    const tally = { made: 0, skipped: 0, failed: 0 };

    const worker = async () => {
      while (queue.length > 0 && Date.now() - started < TIME_BUDGET_MS) {
        const id = queue.shift()!;
        tally[await makePhotoPreview(id)]++;
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));

    return NextResponse.json({ success: true, ...tally, left: queue.length });
  });
}
