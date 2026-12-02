import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { creatorWhere, requestWhere, requireAccess } from "@/lib/access/server";
import { CURRENCIES, readContract } from "@/lib/accountability";
import { customRequestWhere } from "@/lib/customs-server";

/**
 * Set (or clear) what one custom sold for. creators.contract. A custom
 * already marked paid keeps its price until it's marked not paid.
 */

const putSchema = z.object({
  salePrice: z.number().positive("Enter what it sold for").max(10_000_000).nullable(),
  currency: z.enum(CURRENCIES),
  note: z.string().trim().max(300).optional(),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; requestId: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id, requestId } = await params;
    const creator = await db.creator.findFirst({
      where: { AND: [creatorWhere(access), { id }] },
      select: { id: true, agencyId: true, contract: true },
    });
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    const customs = readContract(creator.contract)?.customs;
    if (!customs) return NextResponse.json({ error: "Add a custom-request clause to the contract first" }, { status: 400 });

    const request = await db.contentRequest.findFirst({
      where: { AND: [{ id: requestId, creatorId: id }, customRequestWhere(customs), requestWhere(access)] },
      select: { id: true, title: true, customSale: { select: { id: true, paidAt: true } } },
    });
    if (!request) return NextResponse.json({ error: "That isn't one of their custom requests" }, { status: 404 });
    if (request.customSale?.paidAt) {
      return NextResponse.json({ error: "It's marked paid. Mark it not paid to change the price." }, { status: 409 });
    }

    const parsed = putSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the price and try again" }, { status: 400 });
    }
    const { salePrice, currency, note } = parsed.data;
    if (salePrice === null) {
      if (request.customSale) await db.customSale.delete({ where: { id: request.customSale.id } });
      return NextResponse.json({ ok: true });
    }
    const salePriceCents = Math.round(salePrice * 100);
    await db.customSale.upsert({
      where: { requestId },
      create: {
        agencyId: creator.agencyId,
        creatorId: id,
        requestId,
        requestTitle: request.title,
        salePriceCents,
        currency,
        note: note || null,
        createdById: session.user.id,
        createdByName: session.user.name ?? null,
      },
      update: { salePriceCents, currency, requestTitle: request.title, ...(note !== undefined ? { note: note || null } : {}) },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error saving a custom's price:", error);
    return NextResponse.json({ error: "The price couldn't be saved. Try again." }, { status: 424 });
  }
}
