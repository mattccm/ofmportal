"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDueOn } from "@/components/title-wall";
import { addDaysToKey } from "@/lib/due";
import { fmtPercent, lateWords, stepLabel, type AccountabilityStep } from "@/lib/accountability";
import { cn } from "@/lib/utils";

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
  const [t, setT] = useState<CreatorTicker | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("creatorToken");
    if (!token) return;
    let live = true;
    fetch("/api/portal/ticker", { headers: { "x-creator-token": token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setT(d?.ticker ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!t) return null;
  const w = t.thisWeek;
  const end = addDaysToKey(w.weekStart, 6);
  const nothing = w.strikes.length === 0 && t.openLate.length === 0 && t.dueSoon.length === 0;

  return (
    <section aria-labelledby="ticker-h" className="mt-9 lg:mt-0">
      <div className="mb-2 flex min-h-8 items-baseline gap-3">
        <h2 id="ticker-h" className="text-[17px] font-semibold leading-snug">
          Late requests
        </h2>
        <span className="text-[14px] text-ink-2">
          {formatDueOn(w.weekStart)} – {formatDueOn(end)}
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
          <span className="text-[14px] text-ink-2">this week</span>
        </p>
        {w.amount && w.payday && (
          <p className="mt-1 text-[13px] text-ink-2">Comes off your {formatDueOn(w.payday)} pay.</p>
        )}
        {nothing && <p className="mt-2 text-[14px] leading-normal text-ink-2">Nothing late this week.</p>}
        {t.payday && (
          <p className="mt-3 border-t border-line pt-3 text-[14px] leading-normal">
            <span className="font-semibold">Next payday {formatDueOn(t.payday.day)}:</span>{" "}
            {t.payday.late ? (
              <>
                {t.payday.amount} <span className="text-late">−{t.payday.late}</span> for late requests so far, so{" "}
                <span className="font-semibold tabular-nums">{t.payday.net}</span>
              </>
            ) : (
              <span className="tabular-nums">{t.payday.amount}</span>
            )}
          </p>
        )}

        {w.strikes.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {w.strikes.map((s) => (
              <li key={s.id} className="flex items-baseline justify-between gap-3 py-2 text-[14px]">
                <span className="min-w-0">
                  <span className="font-medium">{s.title}</span>
                  <span className="block text-[13px] text-ink-2">{lateWords(s.weeksLate)}</span>
                </span>
                <span className={cn("shrink-0 font-semibold tabular-nums", s.counted ? "text-late" : "text-ink-2")}>
                  {s.waived ? "Waived" : s.overLimit ? "Not counted" : `−${fmtPercent(s.percent)}`}
                </span>
              </li>
            ))}
          </ul>
        )}

        {t.openLate.length > 0 && (
          <>
            <h3 className="mt-4 text-[14px] font-semibold">Still late</h3>
            <ul className="mt-1 space-y-2">
              {t.openLate.map((r) => (
                <li key={r.requestId} className="text-[14px] leading-snug">
                  <Link href={`/creator/requests/${r.requestId}`} className="font-medium underline underline-offset-[3px]">
                    {r.title}
                  </Link>
                  <span className="block text-[13px] text-ink-2">
                    Was due {formatDueOn(r.dueOn)}
                    {r.nextOn && r.nextPercent != null
                      ? `. Submit it before ${formatDueOn(r.nextOn)} to avoid another −${fmtPercent(r.nextPercent)}.`
                      : "."}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {t.dueSoon.length > 0 && (
          <>
            <h3 className="mt-4 text-[14px] font-semibold">Due soon</h3>
            <ul className="mt-1 space-y-2">
              {t.dueSoon.map((r) => (
                <li key={r.requestId} className="text-[14px] leading-snug">
                  <Link href={`/creator/requests/${r.requestId}`} className="font-medium underline underline-offset-[3px]">
                    {r.title}
                  </Link>
                  <span className="block text-[13px] text-ink-2">
                    Due {formatDueOn(r.dueOn)}. −{fmtPercent(r.percent)} if it&apos;s late.
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-4 text-[13px]">
          <Link href="/creator/contract" className="font-medium underline underline-offset-[3px]">
            Your contract
          </Link>
        </p>
        <details className="mt-2 text-[13px] text-ink-2">
          <summary className="cursor-pointer select-none font-medium text-ink">How this works</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-normal">
            {t.rules.steps.map((s, i) => (
              <li key={i}>
                {stepLabel(i, t.rules)}: −{fmtPercent(s.percent)} a request
                {s.maxTasks > 0 ? `, up to ${s.maxTasks} a week` : ""}
              </li>
            ))}
            <li>Never more than −{fmtPercent(t.rules.capPercent)} in one week.</li>
            {t.rules.minNoticeDays > 0 && (
              <li>Only requests sent at least {t.rules.minNoticeDays} days before they&apos;re due count.</li>
            )}
            <li>A request is late once its due day ends in your time zone, until you submit it.</li>
          </ul>
        </details>
      </div>
    </section>
  );
}
