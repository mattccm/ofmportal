import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { validateCreatorSession } from "@/lib/portal-auth";
import { activeRules, money, nextPayday, overdueForPayday, paydayForWeek, weekMoney } from "@/lib/accountability";
import { loadTicker } from "@/lib/accountability-server";

/**
 * The creator's own overdue ticker, when the team has chosen to show it to
 * them. { ticker: null } otherwise. Waiver notes and who waived stay with the
 * team.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await validateCreatorSession(req);
    if (!auth.success) return auth.error;

    const me = await db.creator.findUnique({ where: { id: auth.creator.id }, select: { contract: true } });
    const rules = activeRules(me?.contract);
    if (!rules?.showCreator) return NextResponse.json({ ticker: null });

    // Eight weeks back covers every week that can land on the next payday
    const t = await loadTicker(auth.creator.id, { weeks: 8 });
    if (!t) return NextResponse.json({ ticker: null });

    const rates = t.contract.rates;
    const next = nextPayday(rates, t.today);
    const off = next
      ? overdueForPayday(
          rates,
          next.day,
          [t.thisWeek, ...t.earlier].map((w) => ({ weekStart: w.weekStart, percent: w.percent }))
        )
      : null;
    const week = (w: typeof t.thisWeek) => ({
      weekStart: w.weekStart,
      percent: w.percent,
      capped: w.capped,
      amount: (() => {
        const m = weekMoney(rates, w.weekStart, w.percent);
        return m ? money(m.amount, m.currency) : null;
      })(),
      /** The payday this week's amount comes off */
      payday: paydayForWeek(rates, w.weekStart),
      strikes: w.strikes.map((s) => ({
        id: s.strike.id,
        requestId: s.strike.requestId,
        title: s.strike.requestTitle,
        day: s.strike.day,
        weeksLate: s.strike.weeksLate,
        percent: s.strike.percent,
        counted: s.counted,
        waived: s.strike.waived,
        overLimit: s.overLimit,
      })),
    });

    return NextResponse.json({
      ticker: {
        today: t.today,
        rules: {
          steps: t.rules.steps,
          repeatLast: t.rules.repeatLast,
          capPercent: t.rules.capPercent,
          minNoticeDays: t.rules.minNoticeDays,
        },
        thisWeek: week(t.thisWeek),
        earlier: t.earlier.slice(0, 3).map(week),
        payday: next
          ? {
              day: next.day,
              amount: money(next.amount, next.currency),
              late: off && off.amount > 0 ? money(off.amount, next.currency) : null,
              net: money(Math.max(0, next.amount - (off?.amount ?? 0)), next.currency),
            }
          : null,
        openLate: t.openLate,
        dueSoon: t.dueSoon,
      },
    });
  } catch (error) {
    console.error("Error loading the creator's ticker:", error);
    return NextResponse.json({ ticker: null });
  }
}
