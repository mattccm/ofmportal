import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { creatorWhere, requestWhere, requireAccess } from "@/lib/access/server";
import { CURRENCIES, commissionCents, readContract } from "@/lib/accountability";
import { dayKeyToDate, isDayKey } from "@/lib/due";
import { PAYOUT_SELECT, payoutTotals, toPayoutRow, unrecordedPayslips } from "@/lib/payouts-server";

/**
 * A commission creator's payouts and the agency's share of each.
 *
 * GET   creatorInfo.contract: payouts (newest first), totals, and payslip
 *       screenshots not recorded yet
 * POST  creators.contract: record a payout (usually from a payslip upload)
 * PATCH creators.contract: mark several invoiced (with one invoice number) or paid
 */

async function findCreator(id: string, where: ReturnType<typeof creatorWhere>) {
  return db.creator.findFirst({ where: { AND: [where, { id }] }, select: { id: true, agencyId: true, name: true, contract: true } });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creatorInfo.contract");
    if (gate.error) return gate.error;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(gate.access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    const contract = readContract(creator.contract);

    const [payouts, payslips] = await Promise.all([
      db.creatorPayout.findMany({
        where: { creatorId: id, agencyId: gate.access.agencyId },
        select: PAYOUT_SELECT,
        orderBy: [{ receivedOn: "desc" }, { createdAt: "desc" }],
        take: 200,
      }),
      unrecordedPayslips(gate.access, id, contract?.commission ?? null),
    ]);
    const rows = payouts.map(toPayoutRow);
    return NextResponse.json({ payouts: rows, totals: payoutTotals(rows), payslips });
  } catch (error) {
    console.error("Error loading payouts:", error);
    return NextResponse.json({ error: "Payouts couldn't be loaded" }, { status: 424 });
  }
}

const createSchema = z.object({
  receivedOn: z.string().refine(isDayKey, "Pick the day the money arrived"),
  amount: z.number().positive("Enter the amount they received").max(100_000_000),
  currency: z.enum(CURRENCIES),
  reference: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
  uploadId: z.string().max(100).nullable().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    const commission = readContract(creator.contract)?.commission;
    if (!commission) {
      return NextResponse.json({ error: "Set their commission split on the contract first" }, { status: 400 });
    }

    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the payout and try again" }, { status: 400 });
    }
    const p = parsed.data;
    if (p.uploadId) {
      const upload = await db.upload.findFirst({
        where: { id: p.uploadId, creatorId: id, request: requestWhere(access) },
        select: { id: true, payout: { select: { id: true } } },
      });
      if (!upload) return NextResponse.json({ error: "That screenshot isn't one of theirs" }, { status: 400 });
      if (upload.payout) return NextResponse.json({ error: "That screenshot is already recorded" }, { status: 409 });
    }

    const amountCents = Math.round(p.amount * 100);
    const made = await db.creatorPayout.create({
      data: {
        agencyId: creator.agencyId,
        creatorId: id,
        uploadId: p.uploadId || null,
        receivedOn: dayKeyToDate(p.receivedOn),
        amountCents,
        currency: p.currency,
        reference: p.reference || null,
        note: p.note || null,
        percent: commission.percent,
        commissionCents: commissionCents(amountCents, commission.percent),
        createdById: session.user.id,
        createdByName: session.user.name ?? null,
      },
      select: PAYOUT_SELECT,
    });
    await db.activityLog
      .create({
        data: {
          userId: session.user.id,
          action: "creator.payout_recorded",
          entityType: "Creator",
          entityId: id,
          metadata: { creatorName: creator.name, payoutId: made.id },
        },
      })
      .catch(() => {});
    return NextResponse.json({ payout: toPayoutRow(made) }, { status: 201 });
  } catch (error) {
    console.error("Error recording a payout:", error);
    return NextResponse.json({ error: "The payout couldn't be saved. Try again." }, { status: 424 });
  }
}

const bulkSchema = z.object({
  ids: z.array(z.string().max(100)).min(1).max(200),
  status: z.enum(["open", "invoiced", "paid"]),
  invoiceNumber: z.string().trim().max(60).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });

    const parsed = bulkSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Pick payouts and what to mark them" }, { status: 400 });
    const { ids, status, invoiceNumber } = parsed.data;
    const now = new Date();

    const updated = await db.creatorPayout.updateMany({
      where: { id: { in: ids }, creatorId: id, agencyId: access.agencyId },
      data:
        status === "open"
          ? { status, invoiceNumber: null, invoicedAt: null, paidAt: null }
          : status === "invoiced"
            ? { status, invoicedAt: now, paidAt: null, ...(invoiceNumber !== undefined ? { invoiceNumber: invoiceNumber || null } : {}) }
            : { status, paidAt: now },
    });
    // Paid straight from "to invoice": it was invoiced too
    if (status === "paid") {
      await db.creatorPayout.updateMany({
        where: { id: { in: ids }, creatorId: id, invoicedAt: null },
        data: { invoicedAt: now, ...(invoiceNumber ? { invoiceNumber } : {}) },
      });
    }
    await db.activityLog
      .create({
        data: {
          userId: session.user.id,
          action: `creator.payouts_${status}`,
          entityType: "Creator",
          entityId: id,
          metadata: { creatorName: creator.name, count: updated.count, ...(invoiceNumber ? { invoiceNumber } : {}) },
        },
      })
      .catch(() => {});
    return NextResponse.json({ updated: updated.count });
  } catch (error) {
    console.error("Error updating payouts:", error);
    return NextResponse.json({ error: "That couldn't be saved. Try again." }, { status: 424 });
  }
}
