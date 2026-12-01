import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { canSeeCreator, requireAccess } from "@/lib/access/server";

/**
 * Waive an overdue strike (it stops counting toward the week's figure), or
 * count it again. creators.contract.
 */

const bodySchema = z.object({
  waived: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; strikeId: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id, strikeId } = await params;
    if (!(await canSeeCreator(access, id))) return NextResponse.json({ error: "Creator not found" }, { status: 404 });

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Say whether to waive it" }, { status: 400 });
    const { waived, note } = parsed.data;

    const strike = await db.overdueStrike.findFirst({
      where: { id: strikeId, creatorId: id, agencyId: access.agencyId },
      select: { id: true, requestTitle: true },
    });
    if (!strike) return NextResponse.json({ error: "That strike is gone" }, { status: 404 });

    await db.overdueStrike.update({
      where: { id: strikeId },
      data: waived
        ? {
            waivedAt: new Date(),
            waivedById: session.user.id,
            waivedByName: session.user.name ?? null,
            waivedNote: note || null,
          }
        : { waivedAt: null, waivedById: null, waivedByName: null, waivedNote: null },
    });
    await db.activityLog
      .create({
        data: {
          userId: session.user.id,
          action: waived ? "creator.strike_waived" : "creator.strike_restored",
          entityType: "Creator",
          entityId: id,
          metadata: { strikeId, requestTitle: strike.requestTitle, ...(note ? { note } : {}) },
        },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error waiving a strike:", error);
    return NextResponse.json({ error: "That couldn't be saved. Try again." }, { status: 424 });
  }
}
