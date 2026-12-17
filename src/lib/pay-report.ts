/**
 * A creator's pay report: one pay period's salary, what came off it for late
 * requests, and every request that was due in it. Staff export it (Save as
 * PDF) to send to the creator, so everything in it is in the creator's words:
 * the name they see, their language and their calendar.
 *
 * A period is the weeks a payday covers (see weeksForPayday): the overdue
 * figure of each of those weeks comes off that payday. A creator with no
 * paydays set gets calendar months instead (the weeks starting in the month).
 */

import { db } from "@/lib/db";
import {
  addDaysToKey,
  dayKeyOf,
  dayKeyToDate,
  daysBetweenKeys,
  dueDayOf,
  endOfDayIn,
  localDay,
  safeTimeZone,
  todayIn,
  zonedTimeToInstant,
  type DayKey,
} from "@/lib/due";
import {
  gaveNotice,
  nextPayday,
  overdueForPayday,
  paydaysBetween,
  money,
  paydaysWords,
  payOn,
  rateOn,
  readContract,
  weekFigure,
  weekMoney,
  weekStartOf,
  weeksForPayday,
  type Accountability,
  type CreatorContract,
  type StrikeLike,
} from "@/lib/accountability";
import { settleStrikes } from "@/lib/accountability-server";
import { nameTheySee } from "@/lib/creator-name";
import { langOf, translator, type Lang } from "@/lib/i18n";

const DELIVERED = ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "ARCHIVED"];
const AWAITING = ["PENDING", "IN_PROGRESS", "NEEDS_REVISION"];

export type ReportPeriod =
  | { kind: "payday"; key: DayKey; payday: DayKey }
  | { kind: "month"; key: string; month: string };

export interface ReportStrike {
  id: string;
  title: string;
  dueOn: DayKey;
  /** The day it counted */
  day: DayKey;
  weeksLate: number;
  percent: number;
  counted: boolean;
  waived: boolean;
  overLimit: boolean;
}

export interface ReportWeek {
  weekStart: DayKey;
  percent: number;
  capped: boolean;
  /** What the week's percent comes to, when there's a rate to price it */
  amount: number | null;
  currency: string | null;
  strikes: ReportStrike[];
  /** Still running: its figure can grow */
  open: boolean;
}

export type TaskOutcome = "onTime" | "late" | "open" | "lateOpen";

export interface ReportTask {
  id: string;
  title: string;
  sentOn: DayKey;
  dueOn: DayKey;
  deliveredOn: DayKey | null;
  outcome: TaskOutcome;
  /** Days after the due day it was delivered, or has been late so far */
  daysLate: number;
  /** Sent with enough notice for the overdue rules (always true without a ticker) */
  counts: boolean;
}

export interface PayReport {
  creatorId: string;
  /** The team's name for them (the page around the report only) */
  teamName: string;
  /** The name on the report */
  name: string;
  lang: Lang;
  creatorLang: Lang;
  timeZone: string;
  today: DayKey;
  period: ReportPeriod;
  /** Every period to pick from, newest first */
  periods: ReportPeriod[];
  from: DayKey | null;
  to: DayKey | null;
  /** The period isn't over yet: the figures are so far */
  open: boolean;
  /** The payday's salary, and what came off it (payday periods with a rate only) */
  pay: { amount: number; currency: string; overdue: number; net: number } | null;
  /** "$850.00 a month, paid on the 1st and 15th": the rate on the payday, in the report's language */
  rateText: string | null;
  rules: Pick<Accountability, "steps" | "repeatLast" | "capPercent" | "minNoticeDays"> | null;
  weeks: ReportWeek[];
  tasks: ReportTask[];
}

/** "2026-12" for a day */
const monthOf = (day: DayKey) => day.slice(0, 7);
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** The weeks starting in a calendar month */
function weeksInMonth(month: string, weekStartsOn: number): DayKey[] {
  const first = `${month}-01` as DayKey;
  const out: DayKey[] = [];
  let w = weekStartOf(first, weekStartsOn);
  if (w < first) w = addDaysToKey(w, 7);
  for (; monthOf(w) === month; w = addDaysToKey(w, 7)) out.push(w);
  return out;
}

/** The periods a creator's report can cover, newest first */
function periodsFor(contract: CreatorContract | null, firstDay: DayKey, today: DayKey): ReportPeriod[] {
  const rates = contract?.rates ?? [];
  if (rates.length) {
    const last = nextPayday(rates, today)?.day ?? today;
    const days = paydaysBetween(rates, rates[0].from, last, 60);
    if (days.length) return days.reverse().map((p) => ({ kind: "payday" as const, key: p, payday: p }));
  }
  const out: ReportPeriod[] = [];
  const stop = monthOf(firstDay);
  for (let m = monthOf(today), i = 0; m >= stop && i < 24; m = addMonths(m, -1), i++) {
    out.push({ kind: "month", key: m, month: m });
  }
  return out;
}

/**
 * A creator's report for one period (`periodKey`: a payday "YYYY-MM-DD" or a
 * month "YYYY-MM"; the current one when missing or unknown). Null when the
 * creator doesn't exist. The caller checks the viewer may see the creator.
 */
export async function loadPayReport(
  creatorId: string,
  opts: { periodKey?: string | null; lang?: string | null; now?: Date } = {}
): Promise<PayReport | null> {
  const now = opts.now ?? new Date();
  // Settle first so this week's late requests are on it
  await settleStrikes(creatorId, now).catch((e) => console.error("[pay-report] settle failed", e));

  const creator = await db.creator.findUnique({
    where: { id: creatorId },
    select: { id: true, name: true, portalName: true, language: true, timezone: true, contract: true, createdAt: true },
  });
  if (!creator) return null;

  const contract = readContract(creator.contract);
  const rates = contract?.rates ?? [];
  // Read the rules even when the ticker is off now: earlier weeks keep what they took off
  const rules = contract?.type === "salary" ? contract.accountability : null;
  const tz = safeTimeZone(creator.timezone);
  const today = todayIn(tz, now);
  const weekStartsOn = rules?.weekStartsOn ?? 1;
  const creatorLang = langOf(creator.language);
  const lang = opts.lang === "en" || opts.lang === "es" ? opts.lang : creatorLang;

  const firstDay = [rates[0]?.from, rules?.startsOn, localDay(creator.createdAt, tz)]
    .filter((d): d is DayKey => !!d)
    .sort()[0];
  const periods = periodsFor(contract, firstDay, today);
  // Newest first, so the first is the next payday (or this month) unless another was picked
  const period = periods.find((p) => p.key === opts.periodKey) ?? periods[0];

  const weekStarts = !period
    ? []
    : period.kind === "payday"
      ? weeksForPayday(rates, period.payday, weekStartsOn)
      : weeksInMonth(period.month, weekStartsOn);
  const from = weekStarts[0] ?? null;
  const to = weekStarts.length ? addDaysToKey(weekStarts[weekStarts.length - 1], 6) : null;

  // ---------- the overdue weeks ----------
  const strikeRows =
    rules && weekStarts.length
      ? await db.overdueStrike.findMany({
          where: {
            creatorId,
            weekOf: { in: weekStarts.map(dayKeyToDate) },
            day: { gte: dayKeyToDate(rules.startsOn) },
          },
          orderBy: [{ day: "asc" }],
        })
      : [];
  const weeks: ReportWeek[] = rules
    ? weekStarts.map((w) => {
        const mine: (StrikeLike & { dueOn: DayKey })[] = strikeRows
          .filter((s) => dayKeyOf(s.weekOf) === w)
          .map((s) => ({
            id: s.id,
            requestId: s.requestId,
            requestTitle: s.requestTitle,
            dueOn: dayKeyOf(s.dueOn)!,
            day: dayKeyOf(s.day)!,
            weeksLate: s.weeksLate,
            step: s.step,
            percent: s.percent,
            weekLimit: s.weekLimit,
            waived: !!s.waivedAt,
          }));
        const f = weekFigure(w, mine, rules.capPercent);
        const m = weekMoney(rates, w, f.percent);
        return {
          weekStart: w,
          percent: f.percent,
          capped: f.capped,
          amount: m?.amount ?? null,
          currency: m?.currency ?? null,
          open: addDaysToKey(w, 6) >= today,
          strikes: f.strikes.map((s) => ({
            id: s.strike.id,
            title: s.strike.requestTitle,
            dueOn: s.strike.dueOn,
            day: s.strike.day,
            weeksLate: s.strike.weeksLate,
            percent: s.strike.percent,
            counted: s.counted,
            waived: s.strike.waived,
            overLimit: s.overLimit,
          })),
        };
      })
    : [];

  // ---------- pay ----------
  let pay: PayReport["pay"] = null;
  let rateText: string | null = null;
  if (period?.kind === "payday") {
    const p = nextPayday(rates, period.payday);
    if (p && p.day === period.payday) {
      const off = overdueForPayday(
        rates,
        period.payday,
        weeks.map((w) => ({ weekStart: w.weekStart, percent: w.percent }))
      );
      pay = { amount: p.amount, currency: p.currency, overdue: off.amount, net: Math.max(0, Math.round((p.amount - off.amount) * 100) / 100) };
      // The rate as it stood on the payday, raises included
      const r = rateOn(rates, period.payday);
      const on = payOn(rates, period.payday);
      if (r && on) {
        const t = translator(lang);
        const amount = money(on.amount, on.currency);
        const days = paydaysWords(r, lang);
        rateText = [on.per === "month" ? t("{amount} a month", { amount }) : t("{amount} a week", { amount }), days ? t("paid on {days}", { days }) : ""]
          .filter(Boolean)
          .join(", ");
      }
    }
  }

  // ---------- the requests due in the period ----------
  const requests =
    from && to
      ? await db.contentRequest.findMany({
          where: {
            creatorId,
            status: { notIn: ["DRAFT", "CANCELLED"] },
            OR: [
              { dueOn: { gte: dayKeyToDate(from), lte: dayKeyToDate(to) } },
              { dueOn: null, dueDate: { gte: zonedTimeToInstant(from, 0, 0, 0, tz), lte: endOfDayIn(to, tz) } },
            ],
          },
          select: {
            id: true,
            title: true,
            status: true,
            dueOn: true,
            dueDate: true,
            createdAt: true,
            sentAt: true,
            submittedAt: true,
            reviewedAt: true,
          },
          orderBy: [{ dueOn: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
          take: 500,
        })
      : [];
  const tasks: ReportTask[] = [];
  for (const r of requests) {
    const due = dueDayOf(r, tz);
    if (!due) continue;
    const sentOn = localDay(r.sentAt ?? r.createdAt, tz);
    const delivered = DELIVERED.includes(r.status) ? (r.submittedAt ?? r.reviewedAt) : null;
    const deliveredOn = delivered ? localDay(delivered, tz) : null;
    let outcome: TaskOutcome;
    let daysLate = 0;
    if (deliveredOn) {
      daysLate = Math.max(0, daysBetweenKeys(due, deliveredOn));
      outcome = daysLate > 0 ? "late" : "onTime";
    } else if (AWAITING.includes(r.status)) {
      daysLate = Math.max(0, daysBetweenKeys(due, today));
      outcome = daysLate > 0 ? "lateOpen" : "open";
    } else {
      // Delivered with no record of when: count it on time
      outcome = "onTime";
    }
    tasks.push({
      id: r.id,
      title: r.title,
      sentOn,
      dueOn: due,
      deliveredOn,
      outcome,
      daysLate,
      counts: rules ? gaveNotice(sentOn, due, rules.minNoticeDays) : true,
    });
  }
  tasks.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));

  return {
    creatorId,
    teamName: creator.name,
    name: nameTheySee(creator),
    lang,
    creatorLang,
    timeZone: tz,
    today,
    period: period ?? { kind: "month", key: monthOf(today), month: monthOf(today) },
    periods,
    from,
    to,
    open: !!to && to >= today,
    pay,
    rateText,
    rules: rules
      ? { steps: rules.steps, repeatLast: rules.repeatLast, capPercent: rules.capPercent, minNoticeDays: rules.minNoticeDays }
      : null,
    weeks,
    tasks,
  };
}
