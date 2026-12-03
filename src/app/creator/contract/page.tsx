"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDueOn, formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { cn } from "@/lib/utils";
import { rich, useLang } from "@/components/i18n/language-provider";
import { payTypeWord } from "@/components/portal/contract-link";
import type { T } from "@/lib/i18n";
import {
  customsWords,
  fmtPercent,
  money,
  nextPayday,
  nextRaise,
  payOn,
  rateOn,
  rateWords,
  stepLabel,
  type Accountability,
  type PayType,
  type Rate,
} from "@/lib/accountability";

interface MyContract {
  today: string;
  contract: {
    type: PayType;
    rates: Rate[];
    accountability: Accountability | null;
    commission: { percent: number; dueDays: number } | null;
    customs: { tiers: { withinDays: number; percent: number }[]; laterPercent: number; currency: string } | null;
  } | null;
  payouts: {
    id: string;
    receivedOn: string;
    amountCents: number;
    currency: string;
    percent: number;
    commissionCents: number;
    status: "open" | "invoiced" | "paid";
    invoiceNumber: string | null;
  }[];
  customs: {
    requestId: string;
    title: string;
    deliveredAt: string | null;
    days: number;
    percent: number;
    nextDeadline: string | null;
    salePriceCents: number | null;
    currency: string;
    payCents: number | null;
    paid: boolean;
  }[];
}

const cents = (n: number, c: string) => money(n / 100, c);
const sectionH = "mb-2 text-[17px] font-semibold leading-snug";
const tile = "rounded-[var(--tw-r-tile)] bg-tile p-4";
/** A payout's status: "Not invoiced yet", "Invoiced", "Paid" */
function payoutStatus(status: "open" | "invoiced" | "paid", t: T): string {
  return status === "open" ? t("Not invoiced yet") : status === "invoiced" ? t("Invoiced") : t("Paid");
}

function days(d: number, t: T): string {
  if (d < 1) {
    const h = Math.max(1, Math.round(d * 24));
    return h === 1 ? t("1 hour") : t("{n} hours", { n: h });
  }
  const x = Math.round(d * 10) / 10;
  return x === 1 ? t("1 day") : t("{n} days", { n: x });
}

/** The creator's own contract: their pay, raises, paydays and every clause, with what each has come to. */
export default function CreatorContractPage() {
  const router = useRouter();
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const day = (d: string) => formatDueOn(d, lang);
  const [data, setData] = useState<MyContract | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("creatorToken");
    if (!token) {
      router.push("/login");
      return;
    }
    fetch("/api/portal/contract", { headers: { "x-creator-token": token } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
  }, [router]);

  const back = (
    <Link href="/creator/settings" className="inline-flex min-h-11 items-center gap-1 text-[15px] text-ink-2 hover:text-ink">
      <ChevronLeft className="size-4" aria-hidden="true" />
      {t("Settings")}
    </Link>
  );

  if (failed || (data && !data.contract)) {
    return (
      <div className="px-4 pt-5 lg:max-w-[640px] lg:px-6 lg:pt-10">
        {back}
        <h1 className="mt-2 text-[22px] font-semibold leading-tight lg:text-[26px]">{t("Your contract")}</h1>
        <p className={cn(tile, "mt-4 text-[15px] text-ink-2")}>
          {failed
            ? t("Your contract didn't load. Check your connection, then try again.")
            : t("There's no contract to show here. Ask your team if you think there should be.")}
        </p>
      </div>
    );
  }
  if (!data?.contract) {
    return (
      <div className="px-4 pt-5 lg:max-w-[640px] lg:px-6 lg:pt-10" role="status" aria-label={t("Loading your contract")}>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-6 h-40 w-full" />
      </div>
    );
  }

  const { contract, today } = data;
  const current = rateOn(contract.rates, today);
  const now = payOn(contract.rates, today);
  const raise = nextRaise(contract.rates, today);
  const payday = nextPayday(contract.rates, today);
  const upcoming = contract.rates.find((r) => r.from > today) ?? null;
  const rules = contract.accountability;

  return (
    <div className="px-4 pb-10 pt-5 lg:max-w-[640px] lg:px-6 lg:pt-10">
      {back}
      <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.01em] lg:text-[26px]">{t("Your contract")}</h1>
      <p className="mt-1 text-[15px] leading-normal text-ink-2">{payTypeWord(contract.type, t)}</p>

      {(now || upcoming) && (
        <section aria-labelledby="pay-h" className="mt-6">
          <h2 id="pay-h" className={sectionH}>
            {t("Your pay")}
          </h2>
          <div className={cn(tile, "space-y-3 text-[15px]")}>
            {now ? (
              <p>
                {rich(now.per === "month" ? t("{amount} a month") : t("{amount} a week"), {
                  amount: <span className="text-[22px] font-semibold tabular-nums">{money(now.amount, now.currency)}</span>,
                })}
                {current && <span className="text-ink-2"> {t("since {day}", { day: day(current.from) })}</span>}
              </p>
            ) : (
              upcoming && <p>{t("Starts {day}", { day: day(upcoming.from) })}</p>
            )}
            {current && <p className="text-[14px] text-ink-2">{rateWords(current, lang)}.</p>}
            {raise && (
              <p>
                {rich(raise.per === "month" ? t("Next raise: {amount} a month from {day}") : t("Next raise: {amount} a week from {day}"), {
                  amount: <span className="font-semibold tabular-nums">{money(raise.amount, raise.currency)}</span>,
                  day: day(raise.on),
                })}
              </p>
            )}
            {upcoming && current && <p>{t("From {day}: {rate}", { day: day(upcoming.from), rate: rateWords(upcoming, lang) })}</p>}
            {payday && (
              <p>
                {rich(t("Next payday: {day}, {amount} before anything below"), {
                  day: <span className="font-semibold">{day(payday.day)}</span>,
                  amount: <span className="tabular-nums">{money(payday.amount, payday.currency)}</span>,
                })}
              </p>
            )}
          </div>
        </section>
      )}

      {rules && (
        <section aria-labelledby="late-h" className="mt-8">
          <h2 id="late-h" className={sectionH}>
            {t("Late requests")}
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p className="text-ink-2">{t("A request is late once its due day ends in your time zone, until you submit it.")}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              {rules.steps.map((s, i) => {
                const step = stepLabel(i, rules, lang);
                const percent = fmtPercent(s.percent);
                return (
                  <li key={i}>
                    {s.maxTasks > 0
                      ? t("{step}: −{percent} of a week's pay a request, up to {n} a week", { step, percent, n: s.maxTasks })
                      : t("{step}: −{percent} of a week's pay a request", { step, percent })}
                  </li>
                );
              })}
              <li>{t("Never more than −{percent} in one week.", { percent: fmtPercent(rules.capPercent) })}</li>
              {rules.minNoticeDays > 0 && (
                <li>{t("Only requests sent at least {n} days before they're due count.", { n: rules.minNoticeDays })}</li>
              )}
            </ul>
            {rules.showCreator && (
              <p className="mt-3">
                <Link href="/creator/dashboard" className="font-medium underline underline-offset-[3px]">
                  {t("See this week on your home page")}
                </Link>
              </p>
            )}
          </div>
        </section>
      )}

      {contract.customs && (
        <section aria-labelledby="customs-h" className="mt-8">
          <h2 id="customs-h" className={sectionH}>
            {t("Custom requests")}
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p>{t("You earn a share of what each custom sells for: {terms}.", { terms: customsWords(contract.customs, lang) })}</p>
            <p className="mt-1 text-[14px] text-ink-2">{t("The time runs from when the request is sent to you to when you submit it.")}</p>
            {data.customs.length > 0 && (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {data.customs.map((c) => (
                  <li key={c.requestId} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                    <span className="min-w-0">
                      <Link href={`/creator/requests/${c.requestId}`} className="font-medium underline underline-offset-[3px]">
                        {c.title}
                      </Link>
                      <span className="block text-[13px] text-ink-2">
                        {c.deliveredAt
                          ? c.salePriceCents != null
                            ? t("In after {time}: {percent} of {price}", {
                                time: days(c.days, t),
                                percent: fmtPercent(c.percent),
                                price: cents(c.salePriceCents, c.currency),
                              })
                            : t("In after {time}: {percent}", { time: days(c.days, t), percent: fmtPercent(c.percent) })
                          : c.nextDeadline
                            ? t("Submit by {time} for {percent}", { time: formatStamp(c.nextDeadline, tz, lang), percent: fmtPercent(c.percent) })
                            : t("Submit it for {percent}", { percent: fmtPercent(c.percent) })}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      {c.payCents != null ? (
                        <>
                          <span className="font-semibold">{cents(c.payCents, c.currency)}</span>
                          <span className="block text-[13px] text-ink-2">{c.paid ? t("Paid") : c.deliveredAt ? t("On your next pay") : ""}</span>
                        </>
                      ) : (
                        <span className="text-[13px] text-ink-2">{c.deliveredAt ? t("Price to come") : ""}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {contract.commission && (
        <section aria-labelledby="commission-h" className="mt-8">
          <h2 id="commission-h" className={sectionH}>
            {t("Commission")}
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p>
              {contract.commission.dueDays
                ? t(
                    "The agency's share is {percent} of each payout you receive. Upload each payslip to your payslip request; you're invoiced for the agency's share, due {n} days after the invoice.",
                    { percent: fmtPercent(contract.commission.percent), n: contract.commission.dueDays }
                  )
                : t(
                    "The agency's share is {percent} of each payout you receive. Upload each payslip to your payslip request; you're invoiced for the agency's share.",
                    { percent: fmtPercent(contract.commission.percent) }
                  )}
            </p>
            {data.payouts.length > 0 && (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {data.payouts.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                    <span>
                      {rich(t("{amount} received {day}"), {
                        amount: <span className="font-medium tabular-nums">{cents(p.amountCents, p.currency)}</span>,
                        day: day(p.receivedOn),
                      })}
                      <span className="block text-[13px] text-ink-2">
                        {t("Agency's {percent}: {amount}", { percent: fmtPercent(p.percent), amount: cents(p.commissionCents, p.currency) })}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[13px] text-ink-2">
                      {payoutStatus(p.status, t)}
                      {p.invoiceNumber ? <span className="block">{p.invoiceNumber}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
