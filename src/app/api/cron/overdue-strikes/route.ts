import { NextRequest, NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/cron-auth";
import { runCron } from "@/lib/cron";
import { settleAllStrikes } from "@/lib/accountability-server";

/**
 * Cron: write down overdue strikes for every salaried creator with an overdue
 * ticker (src/lib/accountability-server.ts). Hourly, so a late task is judged
 * by how it stood within the hour of each weekly mark.
 */
export async function GET(req: NextRequest) {
  if (!verifyCronAuth(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return runCron("overdue-strikes", async () => {
    const result = await settleAllStrikes();
    return NextResponse.json({ ok: true, ...result });
  });
}
