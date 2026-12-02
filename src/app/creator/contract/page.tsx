"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDueOn, formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { cn } from "@/lib/utils";
import {
  PAY_TYPE_LABEL,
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
const PAYOUT_STATUS = { open: "Not invoiced yet", invoiced: "Invoiced", paid: "Paid" } as const;

function days(d: number): string {
  if (d < 1) {
    const h = Math.max(1, Math.round(d * 24));
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const x = Math.round(d * 10) / 10;
  return `${x} day${x === 1 ? "" : "s"}`;
}

/** The creator's own contract: their pay, raises, paydays and every clause, with what each has come to. */
export default function CreatorContractPage() {
  const router = useRouter();
  const tz = useViewerTimeZone();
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
      Settings
    </Link>
  );

  if (failed || (data && !data.contract)) {
    return (
      <div className="px-4 pt-5 lg:max-w-[640px] lg:px-6 lg:pt-10">
        {back}
        <h1 className="mt-2 text-[22px] font-semibold leading-tight lg:text-[26px]">Your contract</h1>
        <p className={cn(tile, "mt-4 text-[15px] text-ink-2")}>
          {failed ? "Your contract didn't load. Check your connection, then try again." : "There's no contract to show here. Ask your team if you think there should be."}
        </p>
      </div>
    );
  }
  if (!data?.contract) {
    return (
      <div className="px-4 pt-5 lg:max-w-[640px] lg:px-6 lg:pt-10" role="status" aria-label="Loading your contract">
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
      <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.01em] lg:text-[26px]">Your contract</h1>
      <p className="mt-1 text-[15px] leading-normal text-ink-2">{PAY_TYPE_LABEL[contract.type]}</p>

      {(now || upcoming) && (
        <section aria-labelledby="pay-h" className="mt-6">
          <h2 id="pay-h" className={sectionH}>
            Your pay
          </h2>
          <div className={cn(tile, "space-y-3 text-[15px]")}>
            {now ? (
              <p>
                <span className="text-[22px] font-semibold tabular-nums">{money(now.amount, now.currency)}</span> a {now.per}
                {current && <span className="text-ink-2"> since {formatDueOn(current.from)}</span>}
              </p>
            ) : (
              upcoming && <p>Starts {formatDueOn(upcoming.from)}</p>
            )}
            {current && <p className="text-[14px] text-ink-2">{rateWords(current)}.</p>}
            {raise && (
              <p>
                Next raise: <span className="font-semibold tabular-nums">{money(raise.amount, raise.currency)}</span> a {raise.per}{" "}
                from {formatDueOn(raise.on)}
              </p>
            )}
            {upcoming && current && (
              <p>
                From {formatDueOn(upcoming.from)}: {rateWords(upcoming)}
              </p>
            )}
            {payday && (
              <p>
                Next payday: <span className="font-semibold">{formatDueOn(payday.day)}</span>,{" "}
                <span className="tabular-nums">{money(payday.amount, payday.currency)}</span> before anything below
              </p>
            )}
          </div>
        </section>
      )}

      {rules && (
        <section aria-labelledby="late-h" className="mt-8">
          <h2 id="late-h" className={sectionH}>
            Late requests
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p className="text-ink-2">A request is late once its due day ends in your time zone, until you submit it.</p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              {rules.steps.map((s, i) => (
                <li key={i}>
                  {stepLabel(i, rules)}: −{fmtPercent(s.percent)} of a week&apos;s pay a request
                  {s.maxTasks > 0 ? `, up to ${s.maxTasks} a week` : ""}
                </li>
              ))}
              <li>Never more than −{fmtPercent(rules.capPercent)} in one week.</li>
              {rules.minNoticeDays > 0 && (
                <li>Only requests sent at least {rules.minNoticeDays} days before they&apos;re due count.</li>
              )}
            </ul>
            {rules.showCreator && (
              <p className="mt-3">
                <Link href="/creator/dashboard" className="font-medium underline underline-offset-[3px]">
                  See this week on your home page
                </Link>
              </p>
            )}
          </div>
        </section>
      )}

      {contract.customs && (
        <section aria-labelledby="customs-h" className="mt-8">
          <h2 id="customs-h" className={sectionH}>
            Custom requests
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p>You earn a share of what each custom sells for: {customsWords(contract.customs)}.</p>
            <p className="mt-1 text-[14px] text-ink-2">The time runs from when the request is sent to you to when you submit it.</p>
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
                          ? `In after ${days(c.days)}: ${fmtPercent(c.percent)}${c.salePriceCents != null ? ` of ${cents(c.salePriceCents, c.currency)}` : ""}`
                          : c.nextDeadline
                            ? `Submit by ${formatStamp(c.nextDeadline, tz)} for ${fmtPercent(c.percent)}`
                            : `Submit it for ${fmtPercent(c.percent)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      {c.payCents != null ? (
                        <>
                          <span className="font-semibold">{cents(c.payCents, c.currency)}</span>
                          <span className="block text-[13px] text-ink-2">{c.paid ? "Paid" : c.deliveredAt ? "On your next pay" : ""}</span>
                        </>
                      ) : (
                        <span className="text-[13px] text-ink-2">{c.deliveredAt ? "Price to come" : ""}</span>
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
            Commission
          </h2>
          <div className={cn(tile, "text-[15px]")}>
            <p>
              The agency&apos;s share is {fmtPercent(contract.commission.percent)} of each payout you receive. Upload each payslip to
              your payslip request; you&apos;re invoiced for the agency&apos;s share
              {contract.commission.dueDays ? `, due ${contract.commission.dueDays} days after the invoice` : ""}.
            </p>
            {data.payouts.length > 0 && (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {data.payouts.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                    <span>
                      <span className="font-medium tabular-nums">{cents(p.amountCents, p.currency)}</span> received{" "}
                      {formatDueOn(p.receivedOn)}
                      <span className="block text-[13px] text-ink-2">
                        Agency&apos;s {fmtPercent(p.percent)}: {cents(p.commissionCents, p.currency)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[13px] text-ink-2">
                      {PAYOUT_STATUS[p.status]}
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
