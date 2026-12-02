import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { validateCreatorSession } from "@/lib/portal-auth";
import { readContract } from "@/lib/accountability";
import { safeTimeZone, todayIn } from "@/lib/due";
import { PAYOUT_SELECT, toPayoutRow } from "@/lib/payouts-server";
import { loadCustoms } from "@/lib/customs-server";

/**
 * The creator's own contract, when the team lets them read it
 * (contract.visibleToCreator). { contract: null } otherwise. Internal
 * details stay with the team: which templates count, who recorded what,
 * notes.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await validateCreatorSession(req);
    if (!auth.success) return auth.error;

    const me = await db.creator.findUnique({
      where: { id: auth.creator.id },
      select: { id: true, timezone: true, contract: true },
    });
    const contract = readContract(me?.contract);
    if (!me || !contract || !contract.visibleToCreator) return NextResponse.json({ contract: null });

    const [payouts, customs] = await Promise.all([
      contract.commission
        ? db.creatorPayout.findMany({
            where: { creatorId: me.id },
            select: PAYOUT_SELECT,
            orderBy: [{ receivedOn: "desc" }, { createdAt: "desc" }],
            take: 24,
          })
        : Promise.resolve([]),
      contract.customs ? loadCustoms(null, me.id, contract.customs, new Date(), 20) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      today: todayIn(safeTimeZone(me.timezone)),
      contract: {
        type: contract.type,
        rates: contract.rates,
        accountability: contract.accountability?.enabled ? contract.accountability : null,
        commission: contract.commission ? { percent: contract.commission.percent, dueDays: contract.commission.dueDays } : null,
        customs: contract.customs
          ? { tiers: contract.customs.tiers, laterPercent: contract.customs.laterPercent, currency: contract.customs.currency }
          : null,
      },
      payouts: payouts.map(toPayoutRow).map((p) => ({
        id: p.id,
        receivedOn: p.receivedOn,
        amountCents: p.amountCents,
        currency: p.currency,
        percent: p.percent,
        commissionCents: p.commissionCents,
        status: p.status,
        invoiceNumber: p.invoiceNumber,
      })),
      customs: customs
        .filter((c) => c.requestId)
        .map((c) => ({
          requestId: c.requestId,
          title: c.title,
          deliveredAt: c.deliveredAt,
          days: c.days,
          percent: c.percent,
          nextDeadline: c.nextDeadline,
          salePriceCents: c.salePriceCents,
          currency: c.currency,
          payCents: c.payCents,
          paid: !!c.paidAt,
        })),
    });
  } catch (error) {
    console.error("Error loading the creator's contract:", error);
    return NextResponse.json({ contract: null });
  }
}
