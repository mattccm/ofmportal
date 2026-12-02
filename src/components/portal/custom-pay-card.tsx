"use client";

import { formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { fmtPercent, money } from "@/lib/accountability";
import type { CustomPay } from "@/lib/customs-server";
import { cn } from "@/lib/utils";

const cents = (n: number, c: string) => money(n / 100, c);

function took(fromIso: string, toIso: string): string {
  const days = (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 86_400_000;
  if (days < 1) {
    const h = Math.max(1, Math.round(days * 24));
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const d = Math.round(days * 10) / 10;
  return `${d} day${d === 1 ? "" : "s"}`;
}

/**
 * On a custom request, for the creator: what they earn, and how much more for
 * submitting sooner (their contract's custom-request clause).
 */
export function CustomPayCard({ pay }: { pay: CustomPay }) {
  const tz = useViewerTimeZone();
  const priced = pay.salePriceCents != null;
  const what = (s: CustomPay["steps"][number]) =>
    s.amountCents != null ? cents(s.amountCents, pay.currency) : `${fmtPercent(s.percent)} of the sale`;

  return (
    <section aria-labelledby="custom-pay-h" className="mt-5 rounded-[var(--tw-r-tile)] bg-tile p-4">
      <h2 id="custom-pay-h" className="text-[17px] font-semibold leading-snug">
        Your pay for this custom
      </h2>
      {pay.deliveredAt ? (
        <p className="mt-2 text-[15px] leading-normal">
          {pay.earnedCents != null ? (
            <>
              You earn <span className="font-semibold tabular-nums">{cents(pay.earnedCents, pay.currency)}</span>
              {priced ? ` (${fmtPercent(pay.steps[pay.current]?.percent ?? 0)} of ${cents(pay.salePriceCents!, pay.currency)})` : ""} for
              submitting it in {took(pay.sentAt, pay.deliveredAt)}.{" "}
              <span className="text-ink-2">{pay.paid ? "Paid." : "It's added to your next pay."}</span>
            </>
          ) : (
            <>
              You earn {fmtPercent(pay.steps[pay.current]?.percent ?? 0)} of the sale for submitting it in{" "}
              {took(pay.sentAt, pay.deliveredAt)}. <span className="text-ink-2">The amount shows once the sale price is in.</span>
            </>
          )}
        </p>
      ) : (
        <>
          <p className="mt-1 text-[14px] leading-normal text-ink-2">The sooner you submit it, the more you earn.</p>
          <ol className="mt-3 space-y-1.5">
            {pay.steps.map((s, i) => {
              const now = i === pay.current;
              const gone = i < pay.current;
              return (
                <li
                  key={i}
                  className={cn(
                    "flex items-baseline justify-between gap-3 rounded-[var(--tw-r-ctl)] px-3 py-2 text-[15px]",
                    now ? "bg-tile-hi" : "",
                    gone ? "text-ink-2" : ""
                  )}
                >
                  <span className={cn(gone && "line-through")}>
                    {s.until ? `Submit by ${formatStamp(s.until, tz)}` : "After that"}
                  </span>
                  <span className={cn("shrink-0 tabular-nums", now ? "font-semibold" : "", gone && "line-through")}>{what(s)}</span>
                  {now && <span className="sr-only"> (you&apos;re here)</span>}
                </li>
              );
            })}
          </ol>
          {!priced && (
            <p className="mt-2 text-[13px] text-ink-2">The amounts show once your team adds the sale price.</p>
          )}
        </>
      )}
    </section>
  );
}
