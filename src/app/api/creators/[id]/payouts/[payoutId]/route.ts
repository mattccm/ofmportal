import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { canSeeCreator, requireAccess } from "@/lib/access/server";
import { CURRENCIES, commissionCents } from "@/lib/accountability";
import { dayKeyToDate, isDayKey } from "@/lib/due";
import { PAYOUT_SELECT, toPayoutRow } from "@/lib/payouts-server";

/**
 * One payout: correct it (the agency's share is worked out again at the
 * split it was recorded with), or delete it. creators.contract.
 */

const editSchema = z.object({
  receivedOn: z.string().refine(isDayKey, "Pick the day the money arrived").optional(),
  amount: z.number().positive("Enter the amount they received").max(100_000_000).optional(),
  currency: z.enum(CURRENCIES).optional(),
  reference: z.string().trim().max(200).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  invoiceNumber: z.string().trim().max(60).nullable().optional(),
});

async function gateFor(id: string) {
  const gate = await requireAccess("creators.contract");
  if (gate.error) return { error: gate.error };
  if (!(await canSeeCreator(gate.access, id))) {
    return { error: NextResponse.json({ error: "Creator not found" }, { status: 404 }) };
  }
  return { access: gate.access, session: gate.session };
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; payoutId: string }> }) {
  try {
    const { id, payoutId } = await params;
    const g = await gateFor(id);
    if (g.error) return g.error;
    const existing = await db.creatorPayout.findFirst({
      where: { id: payoutId, creatorId: id, agencyId: g.access.agencyId },
      select: { amountCents: true, percent: true },
    });
    if (!existing) return NextResponse.json({ error: "That payout is gone" }, { status: 404 });

    const parsed = editSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the payout and try again" }, { status: 400 });
    }
    const p = parsed.data;
    const amountCents = p.amount !== undefined ? Math.round(p.amount * 100) : existing.amountCents;
    const updated = await db.creatorPayout.update({
      where: { id: payoutId },
      data: {
        ...(p.receivedOn ? { receivedOn: dayKeyToDate(p.receivedOn) } : {}),
        ...(p.amount !== undefined ? { amountCents, commissionCents: commissionCents(amountCents, existing.percent) } : {}),
        ...(p.currency ? { currency: p.currency } : {}),
        ...(p.reference !== undefined ? { reference: p.reference || null } : {}),
        ...(p.note !== undefined ? { note: p.note || null } : {}),
        ...(p.invoiceNumber !== undefined ? { invoiceNumber: p.invoiceNumber || null } : {}),
      },
      select: PAYOUT_SELECT,
    });
    return NextResponse.json({ payout: toPayoutRow(updated) });
  } catch (error) {
    console.error("Error editing a payout:", error);
    return NextResponse.json({ error: "The payout couldn't be saved. Try again." }, { status: 424 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; payoutId: string }> }) {
  try {
    const { id, payoutId } = await params;
    const g = await gateFor(id);
    if (g.error) return g.error;
    const gone = await db.creatorPayout.deleteMany({ where: { id: payoutId, creatorId: id, agencyId: g.access.agencyId } });
    if (!gone.count) return NextResponse.json({ error: "That payout is gone" }, { status: 404 });
    await db.activityLog
      .create({
        data: {
          userId: g.session.user.id,
          action: "creator.payout_deleted",
          entityType: "Creator",
          entityId: id,
          metadata: { payoutId },
        },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting a payout:", error);
    return NextResponse.json({ error: "The payout couldn't be deleted. Try again." }, { status: 424 });
  }
}
