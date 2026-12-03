"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDueOn } from "@/components/title-wall";
import { addDaysToKey } from "@/lib/due";
import { fmtPercent, lateWords, stepLabel, type AccountabilityStep } from "@/lib/accountability";
import { cn } from "@/lib/utils";
import { rich, useLang } from "@/components/i18n/language-provider";

/**
 * The creator's own overdue ticker on their home page: this week's figure,
 * what's late now and what's due soon. Shows only when their team turned it
 * on (GET /api/portal/ticker returns { ticker: null } otherwise).
 */

interface CreatorTicker {
  today: string;
  rules: { steps: AccountabilityStep[]; repeatLast: boolean; capPercent: number; minNoticeDays: number };
  thisWeek: {
    weekStart: string;
    percent: number;
    capped: boolean;
    amount: string | null;
    payday: string | null;
    strikes: {
      id: string;
      requestId: string | null;
      title: string;
      day: string;
      weeksLate: number;
      percent: number;
      counted: boolean;
      waived: boolean;
      overLimit: boolean;
    }[];
  };
  openLate: { requestId: string; title: string; dueOn: string; weeksLate: number; nextOn: string | null; nextPercent: number | null }[];
  dueSoon: { requestId: string; title: string; dueOn: string; percent: number }[];
  payday: { day: string; amount: string; late: string | null; net: string } | null;
}

export function OverdueTicker() {
  const { t, lang } = useLang();
  const [ticker, setTicker] = useState<CreatorTicker | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("creatorToken");
    if (!token) return;
    let live = true;
    fetch("/api/portal/ticker", { headers: { "x-creator-token": token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setTicker(d?.ticker ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!ticker) return null;
  const w = ticker.thisWeek;
  const end = addDaysToKey(w.weekStart, 6);
  const nothing = w.strikes.length === 0 && ticker.openLate.length === 0 && ticker.dueSoon.length === 0;
  const day = (d: string) => formatDueOn(d, lang);

  return (
    <section aria-labelledby="ticker-h" className="mt-9 lg:mt-0">
      <div className="mb-2 flex min-h-8 items-baseline gap-3">
        <h2 id="ticker-h" className="text-[17px] font-semibold leading-snug">
          {t("Late requests")}
        </h2>
        <span className="text-[14px] text-ink-2">
          {day(w.weekStart)} – {day(end)}
        </span>
      </div>
      <div className="rounded-[10px] bg-tile p-4">
        <p className="flex items-baseline gap-2.5">
          <span
            className={cn(
              "text-[28px] font-extrabold leading-none tracking-[-0.02em] tabular-nums",
              w.percent > 0 ? "text-late" : "text-ink"
            )}
          >
            {w.percent > 0 ? `−${fmtPercent(w.percent)}` : "0%"}
          </span>
          {w.amount && <span className="text-[15px] font-semibold tabular-nums">−{w.amount}</span>}
          <span className="text-[14px] text-ink-2">{t("this week")}</span>
        </p>
        {w.amount && w.payday && (
          <p className="mt-1 text-[13px] text-ink-2">{t("Comes off your {day} pay.", { day: day(w.payday) })}</p>
        )}
        {nothing && <p className="mt-2 text-[14px] leading-normal text-ink-2">{t("Nothing late this week.")}</p>}
        {ticker.payday && (
          <p className="mt-3 border-t border-line pt-3 text-[14px] leading-normal">
            <span className="font-semibold">{t("Next payday {day}:", { day: day(ticker.payday.day) })}</span>{" "}
            {ticker.payday.late ? (
              rich(t("{amount} {late} for late requests so far, so {net}"), {
                amount: ticker.payday.amount,
                late: <span className="text-late">−{ticker.payday.late}</span>,
                net: <span className="font-semibold tabular-nums">{ticker.payday.net}</span>,
              })
            ) : (
              <span className="tabular-nums">{ticker.payday.amount}</span>
            )}
          </p>
        )}

        {w.strikes.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {w.strikes.map((s) => (
              <li key={s.id} className="flex items-baseline justify-between gap-3 py-2 text-[14px]">
                <span className="min-w-0">
                  <span className="font-medium">{s.title}</span>
                  <span className="block text-[13px] text-ink-2">{lateWords(s.weeksLate, lang)}</span>
                </span>
                <span className={cn("shrink-0 font-semibold tabular-nums", s.counted ? "text-late" : "text-ink-2")}>
                  {s.waived ? t("Waived") : s.overLimit ? t("Not counted") : `−${fmtPercent(s.percent)}`}
                </span>
              </li>
            ))}
          </ul>
        )}

        {ticker.openLate.length > 0 && (
          <>
            <h3 className="mt-4 text-[14px] font-semibold">{t("Still late")}</h3>
            <ul className="mt-1 space-y-2">
              {ticker.openLate.map((r) => (
                <li key={r.requestId} className="text-[14px] leading-snug">
                  <Link href={`/creator/requests/${r.requestId}`} className="font-medium underline underline-offset-[3px]">
                    {r.title}
                  </Link>
                  <span className="block text-[13px] text-ink-2">
                    {r.nextOn && r.nextPercent != null
                      ? t("Was due {day}. Submit it before {next} to avoid another −{percent}.", {
                          day: day(r.dueOn),
                          next: day(r.nextOn),
                          percent: fmtPercent(r.nextPercent),
                        })
                      : t("Was due {day}.", { day: day(r.dueOn) })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {ticker.dueSoon.length > 0 && (
          <>
            <h3 className="mt-4 text-[14px] font-semibold">{t("Due soon")}</h3>
            <ul className="mt-1 space-y-2">
              {ticker.dueSoon.map((r) => (
                <li key={r.requestId} className="text-[14px] leading-snug">
                  <Link href={`/creator/requests/${r.requestId}`} className="font-medium underline underline-offset-[3px]">
                    {r.title}
                  </Link>
                  <span className="block text-[13px] text-ink-2">
                    {t("Due {day}. −{percent} if it's late.", { day: day(r.dueOn), percent: fmtPercent(r.percent) })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-4 text-[13px]">
          <Link href="/creator/contract" className="font-medium underline underline-offset-[3px]">
            {t("Your contract")}
          </Link>
        </p>
        <details className="mt-2 text-[13px] text-ink-2">
          <summary className="cursor-pointer select-none font-medium text-ink">{t("How this works")}</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-normal">
            {ticker.rules.steps.map((s, i) => {
              const step = stepLabel(i, ticker.rules, lang);
              const percent = fmtPercent(s.percent);
              return (
                <li key={i}>
                  {s.maxTasks > 0
                    ? t("{step}: −{percent} a request, up to {n} a week", { step, percent, n: s.maxTasks })
                    : t("{step}: −{percent} a request", { step, percent })}
                </li>
              );
            })}
            <li>{t("Never more than −{percent} in one week.", { percent: fmtPercent(ticker.rules.capPercent) })}</li>
            {ticker.rules.minNoticeDays > 0 && (
              <li>{t("Only requests sent at least {n} days before they're due count.", { n: ticker.rules.minNoticeDays })}</li>
            )}
            <li>{t("A request is late once its due day ends in your time zone, until you submit it.")}</li>
          </ul>
        </details>
      </div>
    </section>
  );
}
