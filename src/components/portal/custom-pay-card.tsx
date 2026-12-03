"use client";

import { formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { fmtPercent, money } from "@/lib/accountability";
import type { CustomPay } from "@/lib/customs-server";
import { cn } from "@/lib/utils";
import { rich, useLang } from "@/components/i18n/language-provider";
import type { T } from "@/lib/i18n";

const cents = (n: number, c: string) => money(n / 100, c);

function took(fromIso: string, toIso: string, t: T): string {
  const days = (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 86_400_000;
  if (days < 1) {
    const h = Math.max(1, Math.round(days * 24));
    return h === 1 ? t("1 hour") : t("{n} hours", { n: h });
  }
  const d = Math.round(days * 10) / 10;
  return d === 1 ? t("1 day") : t("{n} days", { n: d });
}

/**
 * On a custom request, for the creator: what they earn, and how much more for
 * submitting sooner (their contract's custom-request clause).
 */
export function CustomPayCard({ pay }: { pay: CustomPay }) {
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const priced = pay.salePriceCents != null;
  const what = (s: CustomPay["steps"][number]) =>
    s.amountCents != null ? cents(s.amountCents, pay.currency) : t("{percent} of the sale", { percent: fmtPercent(s.percent) });
  const time = pay.deliveredAt ? took(pay.sentAt, pay.deliveredAt, t) : "";
  const share = fmtPercent(pay.steps[pay.current]?.percent ?? 0);

  return (
    <section aria-labelledby="custom-pay-h" className="mt-5 rounded-[var(--tw-r-tile)] bg-tile p-4">
      <h2 id="custom-pay-h" className="text-[17px] font-semibold leading-snug">
        {t("Your pay for this custom")}
      </h2>
      {pay.deliveredAt ? (
        <p className="mt-2 text-[15px] leading-normal">
          {pay.earnedCents != null ? (
            <>
              {rich(
                priced
                  ? t("You earn {amount} ({percent} of {price}) for submitting it in {time}.", {
                      percent: share,
                      price: cents(pay.salePriceCents!, pay.currency),
                      time,
                    })
                  : t("You earn {amount} for submitting it in {time}.", { time }),
                { amount: <span className="font-semibold tabular-nums">{cents(pay.earnedCents, pay.currency)}</span> }
              )}{" "}
              <span className="text-ink-2">{pay.paid ? t("Paid.") : t("It's added to your next pay.")}</span>
            </>
          ) : (
            <>
              {t("You earn {percent} of the sale for submitting it in {time}.", { percent: share, time })}{" "}
              <span className="text-ink-2">{t("The amount shows once the sale price is in.")}</span>
            </>
          )}
        </p>
      ) : (
        <>
          <p className="mt-1 text-[14px] leading-normal text-ink-2">{t("The sooner you submit it, the more you earn.")}</p>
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
                    {s.until ? t("Submit by {time}", { time: formatStamp(s.until, tz, lang) }) : t("After that")}
                  </span>
                  <span className={cn("shrink-0 tabular-nums", now ? "font-semibold" : "", gone && "line-through")}>{what(s)}</span>
                  {now && <span className="sr-only"> {t("(you're here)")}</span>}
                </li>
              );
            })}
          </ol>
          {!priced && (
            <p className="mt-2 text-[13px] text-ink-2">{t("The amounts show once your team adds the sale price.")}</p>
          )}
        </>
      )}
    </section>
  );
}
