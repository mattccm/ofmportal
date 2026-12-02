import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { creatorWhere, requestWhere, requireAccess } from "@/lib/access/server";
import { commissionCents, customTier, readContract } from "@/lib/accountability";
import { customRequestWhere, customTotals, deliveredAtOf, loadCustoms } from "@/lib/customs-server";

/**
 * A creator's custom requests under their custom-request clause.
 *
 * GET   creatorInfo.contract: customs with sale price, delivery time and pay
 * PATCH creators.contract: mark customs paid (keeps the share and amount as
 *       they are now) or not paid
 */

async function findCreator(id: string, where: ReturnType<typeof creatorWhere>) {
  return db.creator.findFirst({ where: { AND: [where, { id }] }, select: { id: true, name: true, contract: true } });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creatorInfo.contract");
    if (gate.error) return gate.error;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(gate.access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    const customs = readContract(creator.contract)?.customs;
    if (!customs) return NextResponse.json({ customs: [], totals: customTotals([]) });
    const rows = await loadCustoms(gate.access, id, customs);
    return NextResponse.json({ customs: rows, totals: customTotals(rows) });
  } catch (error) {
    console.error("Error loading customs:", error);
    return NextResponse.json({ error: "Customs couldn't be loaded" }, { status: 424 });
  }
}

const patchSchema = z.object({
  requestIds: z.array(z.string().max(100)).min(1).max(200),
  paid: z.boolean(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    const customs = readContract(creator.contract)?.customs;
    if (!customs) return NextResponse.json({ error: "Add a custom-request clause to the contract first" }, { status: 400 });

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Pick customs and whether they're paid" }, { status: 400 });
    const { requestIds, paid } = parsed.data;

    const requests = await db.contentRequest.findMany({
      where: { AND: [{ id: { in: requestIds }, creatorId: id }, customRequestWhere(customs), requestWhere(access)] },
      select: { id: true, status: true, createdAt: true, submittedAt: true, reviewedAt: true, customSale: true },
    });
    const now = new Date();
    let changed = 0;
    for (const r of requests) {
      const sale = r.customSale;
      if (!sale) continue;
      if (!paid) {
        if (!sale.paidAt) continue;
        await db.customSale.update({ where: { id: sale.id }, data: { paidAt: null, paidPercent: null, paidCents: null } });
        changed++;
        continue;
      }
      if (sale.paidAt) continue;
      const delivered = deliveredAtOf(r);
      if (!delivered) continue; // not delivered yet: nothing to pay
      const t = customTier(customs, sale.sentAt ?? r.createdAt, delivered, now);
      await db.customSale.update({
        where: { id: sale.id },
        data: { paidAt: now, paidPercent: t.percent, paidCents: commissionCents(sale.salePriceCents, t.percent) },
      });
      changed++;
    }
    await db.activityLog
      .create({
        data: {
          userId: session.user.id,
          action: paid ? "creator.customs_paid" : "creator.customs_unpaid",
          entityType: "Creator",
          entityId: id,
          metadata: { creatorName: creator.name, count: changed },
        },
      })
      .catch(() => {});
    return NextResponse.json({ updated: changed });
  } catch (error) {
    console.error("Error marking customs paid:", error);
    return NextResponse.json({ error: "That couldn't be saved. Try again." }, { status: 424 });
  }
}
