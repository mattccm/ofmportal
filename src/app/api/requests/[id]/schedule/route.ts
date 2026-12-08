import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAccess, requestWhere } from "@/lib/access/server";
import { db } from "@/lib/db";
import { invalidateCache } from "@/lib/cache";
import { sendTimeProblem } from "@/lib/request-schedule";

const scheduleSchema = z.object({
  // When it goes to the creator; null keeps it as a plain draft
  sendAt: z.string().datetime({ offset: true, message: "Pick a day and time to send it." }).nullable(),
  // Email/text them when it goes
  notify: z.boolean().optional(),
});

/**
 * PATCH - Schedule a draft, change when it sends, or unschedule it.
 * Sending it early is POST ../publish ("Send now").
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("requests.create");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id } = await params;

    const parsed = scheduleSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid schedule" }, { status: 400 });
    const { notify } = parsed.data;
    const sendAt = parsed.data.sendAt ? new Date(parsed.data.sendAt) : null;

    const existing = await db.contentRequest.findFirst({
      where: { AND: [requestWhere(access), { id }] },
      select: { id: true, title: true, status: true, dueDate: true, sendAt: true },
    });
    if (!existing) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (existing.status !== "DRAFT") {
      return NextResponse.json({ error: "This request has already been sent." }, { status: 409 });
    }

    if (sendAt) {
      const problem = sendTimeProblem(sendAt, existing.dueDate);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    // Only while it's still a draft: the cron may have just sent it
    const updated = await db.contentRequest.updateMany({
      where: { id, agencyId: session.user.agencyId, status: "DRAFT" },
      data: { sendAt, ...(notify !== undefined ? { notifyOnSend: notify } : {}) },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "This request has already been sent." }, { status: 409 });
    }

    await db.activityLog.create({
      data: {
        userId: session.user.id,
        action: sendAt ? "request.scheduled" : "request.unscheduled",
        entityType: "ContentRequest",
        entityId: id,
        metadata: {
          title: existing.title,
          ...(sendAt ? { sendAt: sendAt.toISOString() } : {}),
          ...(existing.sendAt ? { was: existing.sendAt.toISOString() } : {}),
        },
      },
    });

    invalidateCache.request(id, session.user.agencyId);
    return NextResponse.json({ success: true, sendAt: sendAt?.toISOString() ?? null });
  } catch (error) {
    console.error("Error scheduling request:", error);
    return NextResponse.json({ error: "Couldn't change when it sends" }, { status: 500 });
  }
}
