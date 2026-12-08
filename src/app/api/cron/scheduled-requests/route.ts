import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyCronAuth } from "@/lib/cron-auth";
import { runCron } from "@/lib/cron";
import { publishDraft } from "@/lib/request-publish";

/**
 * Cron: send scheduled requests.
 *
 * Runs every 5 minutes. A request scheduled in the composer waits as a DRAFT
 * with sendAt; once that moment passes it goes to the creator exactly as
 * "Publish request" sends it (src/lib/request-publish.ts), with or without
 * the email/text as it was scheduled. publishDraft claims each one first, so
 * an overlapping run or a "Send now" click never sends one twice.
 */

const BATCH = 50;

export async function GET(req: NextRequest) {
  if (!verifyCronAuth(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return runCron("scheduled-requests", async () => {
    const due = await db.contentRequest.findMany({
      where: { status: "DRAFT", sendAt: { lte: new Date() } },
      select: { id: true, agencyId: true, notifyOnSend: true, agency: { select: { name: true } } },
      orderBy: { sendAt: "asc" },
      take: BATCH,
    });

    let sent = 0;
    let failed = 0;
    for (const r of due) {
      try {
        const done = await publishDraft({
          id: r.id,
          agencyId: r.agencyId,
          agencyName: r.agency.name,
          userId: null,
          notify: r.notifyOnSend,
        });
        if (done) sent++;
      } catch (error) {
        failed++;
        console.error(`[scheduled-requests] ${r.id} failed:`, error);
      }
    }

    return NextResponse.json({ success: true, due: due.length, sent, failed });
  });
}
