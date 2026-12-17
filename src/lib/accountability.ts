/**
 * Contracts and the overdue ticker. Client-safe: no database.
 *
 * A creator's contract (Creator.contract, JSON) says how they're paid and,
 * for salaried creators, the overdue rules their pay follows. The default
 * rules are the agency's Productivity Accountability clause:
 *
 *   overdue              -5% a task, up to 6 tasks a week
 *   1 week overdue       -10% a task, up to 7 tasks a week
 *   2+ weeks overdue     -10% a task, up to 7 tasks, every week it stays late
 *   never more than -100%, and only for tasks given at least a week
 *
 * How a late task is counted: the deadline is 23:59:59 on the due day in the
 * creator's time zone (src/lib/due.ts). A task still owed at that moment is a
 * strike on the next day; still owed 7 days later, another strike at the next
 * step; and so on every 7 days. Each strike lands in the week (in the
 * creator's calendar) of the day it happened. Strikes are written down once
 * (OverdueStrike rows, see accountability-server.ts) so a week's figure never
 * changes by itself afterwards; staff can waive a strike.
 */

import { addDaysToKey, daysBetweenKeys, isDayKey, type DayKey } from "./due";
import { listOf, translator, type Lang } from "./i18n";

export const PAY_TYPES = ["salary", "commission", "other"] as const;
export type PayType = (typeof PAY_TYPES)[number];
export const PAY_TYPE_LABEL: Record<PayType, string> = {
  salary: "Salary",
  commission: "Commission",
  other: "Other",
};

/**
 * A commission creator is paid by the platform and sends a payslip
 * screenshot; the agency invoices them its share of each payout
 * (CreatorPayout rows, amounts in cents).
 */
export interface Commission {
  /** The agency's share of each payout, in percent */
  percent: number;
  /** The currency payouts usually arrive in */
  currency: string;
  /** The template of their payslip task; null = any request with "payslip" in its name */
  payslipTemplateId: string | null;
  /** Invoices are due this many days after they're sent */
  dueDays: number;
}

/**
 * A custom-request clause: the creator earns a share of a custom's sale
 * price, more the faster they deliver it. Delivered within tiers[0].withinDays
 * of being sent earns tiers[0].percent, and so on; later than every tier
 * earns laterPercent. ("$75 in the first 3 days, $62.50 after 3 days, $50
 * after a week" on a $250 sale = 30% within 3, 25% within 7, then 20%.)
 */
export interface Customs {
  /** The template of their custom requests; null = any request with "custom" in its name */
  templateId: string | null;
  tiers: { withinDays: number; percent: number }[];
  laterPercent: number;
  /** The currency sale prices are usually in */
  currency: string;
}

export const DEFAULT_CUSTOMS: Omit<Customs, "currency" | "templateId"> = {
  tiers: [
    { withinDays: 3, percent: 30 },
    { withinDays: 7, percent: 25 },
  ],
  laterPercent: 20,
};

const DAY_MS = 86_400_000;

/** The share a custom earns, from when it was sent and delivered (now, while it isn't) */
export function customTier(
  terms: Pick<Customs, "tiers" | "laterPercent">,
  sentAt: Date | string,
  deliveredAt: Date | string | null,
  now: Date = new Date()
): { percent: number; days: number; tier: number; delivered: boolean; nextDeadline: string | null } {
  const sent = new Date(sentAt).getTime();
  const end = deliveredAt ? new Date(deliveredAt).getTime() : now.getTime();
  const days = Math.max(0, (end - sent) / DAY_MS);
  const tiers = [...terms.tiers].sort((a, b) => a.withinDays - b.withinDays);
  const i = tiers.findIndex((t) => days <= t.withinDays);
  const percent = i === -1 ? terms.laterPercent : tiers[i].percent;
  // While it's open: until when it still earns this share
  const nextDeadline = !deliveredAt && i !== -1 ? new Date(sent + tiers[i].withinDays * DAY_MS).toISOString() : null;
  return { percent, days, tier: i === -1 ? tiers.length : i, delivered: !!deliveredAt, nextDeadline };
}

/** Whether a request counts as one of the creator's customs under their clause */
export function isCustomRequest(
  terms: Pick<Customs, "templateId">,
  r: { templateId: string | null | undefined; templateName?: string | null; title: string }
): boolean {
  if (terms.templateId) return r.templateId === terms.templateId;
  return /custom/i.test(r.templateName ?? "") || /custom/i.test(r.title);
}

export interface CustomPayStep {
  percent: number;
  /** Their pay at this step, when the sale price is known */
  amountCents: number | null;
  /** The moment this step ends (null for the last: "after that") */
  until: string | null;
}

/** Every step of a custom's pay, from when it was sent: what it pays and until when */
export function customSteps(
  terms: Pick<Customs, "tiers" | "laterPercent">,
  sentAt: Date | string,
  salePriceCents: number | null
): CustomPayStep[] {
  const sent = new Date(sentAt).getTime();
  const tiers = [...terms.tiers].sort((a, b) => a.withinDays - b.withinDays);
  const pay = (p: number) => (salePriceCents == null ? null : commissionCents(salePriceCents, p));
  return [
    ...tiers.map((t) => ({ percent: t.percent, amountCents: pay(t.percent), until: new Date(sent + t.withinDays * DAY_MS).toISOString() })),
    { percent: terms.laterPercent, amountCents: pay(terms.laterPercent), until: null },
  ];
}

/** "within 3 days 30%, within 7 days 25%, later 20%" (`lang`: the creator's words) */
export function customsWords(terms: Pick<Customs, "tiers" | "laterPercent">, lang: Lang = "en"): string {
  const t = translator(lang);
  const tiers = [...terms.tiers].sort((a, b) => a.withinDays - b.withinDays);
  const parts = tiers.map((x) =>
    x.withinDays === 1
      ? t("{percent} if delivered within 1 day", { percent: fmtPercent(x.percent) })
      : t("{percent} if delivered within {n} days", { percent: fmtPercent(x.percent), n: x.withinDays })
  );
  parts.push(t("{percent} after that", { percent: fmtPercent(terms.laterPercent) }));
  return parts.join(", ");
}

/** The agency's share of a payout, in cents (rounded to the cent) */
export function commissionCents(amountCents: number, percent: number): number {
  return Math.round((amountCents * percent) / 100);
}

export const PAYOUT_STATUSES = ["open", "invoiced", "paid"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const RATE_PERIODS = ["week", "month"] as const;
export type RatePer = (typeof RATE_PERIODS)[number];

export interface Raise {
  /** Added each time */
  amount: number;
  /** Every `every` weeks or months after the rate's start day */
  every: number;
  unit: RatePer;
  /** Stops rising here; null = no ceiling */
  upTo: number | null;
}

/**
 * One rate, from a day until the next rate starts. A raise that follows a
 * formula ("+$50 a month up to $1,600") lives inside a rate; a one-off change
 * is a new rate from a later day, so earlier weeks keep the pay they had.
 */
export interface Rate {
  /** The first day of this rate (the creator's calendar) */
  from: DayKey;
  /** The amount on `from` */
  amount: number;
  currency: string;
  per: RatePer;
  /** Paydays: days of the month (31 = the last day) for a monthly rate, one weekday (0 Sunday) for a weekly one */
  payDays: number[];
  raise: Raise | null;
}

export interface AccountabilityStep {
  /** Taken off per late task, in percent of the rate */
  percent: number;
  /** Most tasks this step counts in one week; 0 = no limit */
  maxTasks: number;
}

export interface Accountability {
  enabled: boolean;
  /** steps[0]: just overdue, steps[1]: a week overdue, steps[2]: two weeks... */
  steps: AccountabilityStep[];
  /** The last step counts again every further week a task stays late */
  repeatLast: boolean;
  /** A week never takes off more than this */
  capPercent: number;
  /** Only tasks sent at least this many days before they were due count */
  minNoticeDays: number;
  /** 0 Sunday ... 6 Saturday; the clause's weeks start on Monday */
  weekStartsOn: number;
  /** Strikes count from this day (the creator's calendar) */
  startsOn: DayKey;
  /** The creator sees their own ticker in their portal */
  showCreator: boolean;
}

export interface CreatorContract {
  version: 1;
  type: PayType;
  /** Oldest first; empty when no pay is set */
  rates: Rate[];
  accountability: Accountability | null;
  /** The agency's split, for commission creators */
  commission: Commission | null;
  /** The custom-request clause, if they have one */
  customs: Customs | null;
  /** The creator can read this contract in their portal */
  visibleToCreator: boolean;
}

export const CURRENCIES = ["USD", "GBP", "EUR", "AUD", "CAD", "ARS"] as const;

export const DEFAULT_STEPS: AccountabilityStep[] = [
  { percent: 5, maxTasks: 6 },
  { percent: 10, maxTasks: 7 },
  { percent: 10, maxTasks: 7 },
];

export function defaultAccountability(today: DayKey): Accountability {
  return {
    enabled: true,
    steps: DEFAULT_STEPS.map((s) => ({ ...s })),
    repeatLast: true,
    capPercent: 100,
    minNoticeDays: 7,
    weekStartsOn: 1,
    startsOn: today,
    showCreator: false,
  };
}

// ---------- reading stored JSON ----------

const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const money2 = (n: number) => Math.round(n * 100) / 100;
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** The stored contract, tolerant of missing or odd values; null = none set */
export function readContract(raw: unknown): CreatorContract | null {
  const o = obj(raw);
  if (!o) return null;
  // "revenueShare" was the first name for commission
  const rawType = o.type === "revenueShare" ? "commission" : o.type;
  const type = (PAY_TYPES as readonly string[]).includes(rawType as string) ? (rawType as PayType) : "other";
  const cm = obj(o.commission);
  const commission: Commission | null =
    cm && Number(cm.percent) > 0
      ? {
          percent: num(cm.percent, 0, 100, 0),
          currency: typeof cm.currency === "string" && /^[A-Z]{3}$/.test(cm.currency) ? cm.currency : "USD",
          payslipTemplateId: typeof cm.payslipTemplateId === "string" && cm.payslipTemplateId ? cm.payslipTemplateId : null,
          dueDays: Math.round(num(cm.dueDays, 0, 365, 7)),
        }
      : null;
  // An early contract held a single `rate` with no start day
  const old = obj(o.rate);
  const rawRates: unknown[] = Array.isArray(o.rates) ? o.rates : old ? [{ from: "2000-01-01", ...old }] : [];
  const rates = rawRates
    .map(obj)
    .filter((r): r is Record<string, unknown> => !!r && Number(r.amount) > 0 && isDayKey(r.from))
    .slice(0, 50)
    .map((r): Rate => {
      const per = (RATE_PERIODS as readonly string[]).includes(r.per as string) ? (r.per as RatePer) : "week";
      const ra = obj(r.raise);
      const raiseAmount = ra ? num(ra.amount, 0, 10_000_000, 0) : 0;
      const upTo = ra && ra.upTo != null && ra.upTo !== "" ? money2(num(ra.upTo, 0, 100_000_000, 0)) : 0;
      return {
        from: r.from as DayKey,
        amount: money2(Number(r.amount)),
        currency: typeof r.currency === "string" && /^[A-Z]{3}$/.test(r.currency) ? r.currency : "USD",
        per,
        payDays: (Array.isArray(r.payDays) ? r.payDays : [])
          .map((d) => Math.round(Number(d)))
          .filter((d) => (per === "month" ? d >= 1 && d <= 31 : d >= 0 && d <= 6))
          .filter((d, i, a) => a.indexOf(d) === i)
          .sort((a, b) => a - b)
          .slice(0, per === "month" ? 31 : 1),
        raise:
          ra && raiseAmount > 0
            ? {
                amount: money2(raiseAmount),
                every: Math.round(num(ra.every, 1, 52, 1)),
                unit: (RATE_PERIODS as readonly string[]).includes(ra.unit as string) ? (ra.unit as RatePer) : per,
                upTo: upTo > 0 ? upTo : null,
              }
            : null,
      };
    })
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
    .filter((r, i, a) => i === a.length - 1 || r.from !== a[i + 1].from);
  const a = obj(o.accountability);
  let accountability: Accountability | null = null;
  if (a) {
    const steps = Array.isArray(a.steps)
      ? a.steps
          .map(obj)
          .filter((s): s is Record<string, unknown> => !!s)
          .slice(0, 8)
          .map((s) => ({ percent: num(s.percent, 0, 100, 0), maxTasks: Math.round(num(s.maxTasks, 0, 99, 0)) }))
      : [];
    accountability = {
      enabled: a.enabled !== false && steps.length > 0,
      steps,
      repeatLast: a.repeatLast !== false,
      capPercent: num(a.capPercent, 0, 100, 100),
      minNoticeDays: Math.round(num(a.minNoticeDays, 0, 60, 7)),
      weekStartsOn: Math.round(num(a.weekStartsOn, 0, 6, 1)),
      startsOn: isDayKey(a.startsOn) ? a.startsOn : "2000-01-01",
      showCreator: a.showCreator === true,
    };
  }
  const cu = obj(o.customs);
  const customTiers = cu && Array.isArray(cu.tiers)
    ? cu.tiers
        .map(obj)
        .filter((t): t is Record<string, unknown> => !!t)
        .map((t) => ({ withinDays: num(t.withinDays, 0, 365, 0), percent: num(t.percent, 0, 100, 0) }))
        .filter((t) => t.withinDays > 0)
        .sort((a, b) => a.withinDays - b.withinDays)
        .slice(0, 6)
    : [];
  const customs: Customs | null = cu
    ? {
        templateId: typeof cu.templateId === "string" && cu.templateId ? cu.templateId : null,
        tiers: customTiers,
        laterPercent: num(cu.laterPercent, 0, 100, 0),
        currency: typeof cu.currency === "string" && /^[A-Z]{3}$/.test(cu.currency) ? cu.currency : "USD",
      }
    : null;
  return {
    version: 1,
    type,
    rates,
    accountability,
    commission: type === "commission" ? commission : null,
    customs: type === "commission" ? null : customs,
    visibleToCreator: o.visibleToCreator !== false,
  };
}

/** The rules in force, or null when this creator has no overdue ticker */
export function activeRules(raw: unknown): Accountability | null {
  const c = readContract(raw);
  return c?.type === "salary" && c.accountability?.enabled ? c.accountability : null;
}

// ---------- the calendar ----------

/** 0 Sunday ... 6 Saturday for a calendar day */
export function weekdayOf(day: DayKey): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The first day of the week a day falls in */
export function weekStartOf(day: DayKey, weekStartsOn: number): DayKey {
  return addDaysToKey(day, -((weekdayOf(day) - weekStartsOn + 7) % 7));
}

/** Which step a strike k weeks late uses, or null when the rules stop counting */
export function stepFor(weeksLate: number, rules: Pick<Accountability, "steps" | "repeatLast">): number | null {
  if (weeksLate < rules.steps.length) return weeksLate;
  return rules.repeatLast && rules.steps.length ? rules.steps.length - 1 : null;
}

/** Whether a task given on `sentDay` and due on `dueDay` gave enough notice to count */
export function gaveNotice(sentDay: DayKey, dueDay: DayKey, minNoticeDays: number): boolean {
  return daysBetweenKeys(sentDay, dueDay) >= minNoticeDays;
}

/** The day strike k of a task due on `dueDay` happens (the day after each 7-day mark) */
export function strikeDay(dueDay: DayKey, weeksLate: number): DayKey {
  return addDaysToKey(dueDay, 1 + 7 * weeksLate);
}

// ---------- a week's figure ----------

export interface StrikeLike {
  id: string;
  requestId: string | null;
  requestTitle: string;
  day: DayKey;
  weeksLate: number;
  step: number;
  percent: number;
  weekLimit: number;
  waived: boolean;
}

export interface WeekStrike<S extends StrikeLike = StrikeLike> {
  strike: S;
  /** Counted toward the week's figure (false: waived, or past the step's weekly limit) */
  counted: boolean;
  /** Not counted because the step already had its most tasks this week */
  overLimit: boolean;
}

export interface WeekFigure<S extends StrikeLike = StrikeLike> {
  weekStart: DayKey;
  strikes: WeekStrike<S>[];
  /** Before the cap */
  rawPercent: number;
  /** What comes off the rate this week */
  percent: number;
  capped: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** One week's strikes → what comes off, with each step's weekly limit and the cap */
export function weekFigure<S extends StrikeLike>(
  weekStart: DayKey,
  strikes: S[],
  capPercent: number
): WeekFigure<S> {
  const sorted = [...strikes].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.weeksLate - b.weeksLate || a.id.localeCompare(b.id)));
  const usedByStep = new Map<number, number>();
  let raw = 0;
  const out: WeekStrike<S>[] = sorted.map((s) => {
    if (s.waived) return { strike: s, counted: false, overLimit: false };
    const used = usedByStep.get(s.step) ?? 0;
    if (s.weekLimit > 0 && used >= s.weekLimit) return { strike: s, counted: false, overLimit: true };
    usedByStep.set(s.step, used + 1);
    raw += s.percent;
    return { strike: s, counted: true, overLimit: false };
  });
  const percent = Math.min(round2(raw), capPercent);
  return { weekStart, strikes: out, rawPercent: round2(raw), percent, capped: raw > capPercent };
}

/** Strikes grouped into weeks (newest first), each with its figure */
export function weekFigures<S extends StrikeLike & { weekOf: DayKey }>(strikes: S[], capPercent: number): WeekFigure<S>[] {
  const byWeek = new Map<DayKey, S[]>();
  for (const s of strikes) {
    const list = byWeek.get(s.weekOf) ?? [];
    list.push(s);
    byWeek.set(s.weekOf, list);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([week, list]) => weekFigure(week, list, capPercent));
}

/** "−15%", or "−15% · −$75.00" when the rate is weekly */
export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

// ---------- pay ----------

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const keyOfParts = (y: number, m: number, d: number) =>
  `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Days in a month (m is 1-12) */
function daysIn(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Whole months from `from` to `to`. A month runs to the same day, or the month's last day when it's shorter (31 Jan to 28 Feb is 1). */
export function monthsBetween(from: DayKey, to: DayKey): number {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < Math.min(d1, daysIn(y2, m2)) ? 1 : 0);
}

/** `n` months after a day, kept inside the month (31 Jan + 1 = 28 Feb) */
export function addMonthsToKey(day: DayKey, n: number): DayKey {
  const [y, m, d] = day.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const yy = first.getUTCFullYear();
  const mm = first.getUTCMonth() + 1;
  return keyOfParts(yy, mm, Math.min(d, daysIn(yy, mm)));
}

/** The rate in force on a day (null before the first one starts) */
export function rateOn(rates: Rate[], day: DayKey): Rate | null {
  let found: Rate | null = null;
  for (const r of rates) if (r.from <= day) found = r;
  return found;
}

/** How many raises a rate has had by a day */
function raisesBy(r: Rate, day: DayKey): number {
  if (!r.raise || day < r.from) return 0;
  const units = r.raise.unit === "month" ? monthsBetween(r.from, day) : Math.floor(daysBetweenKeys(r.from, day) / 7);
  return Math.max(0, Math.floor(units / r.raise.every));
}

/** The amount a rate pays on a day, raises and ceiling included */
export function amountOn(r: Rate, day: DayKey): number {
  const raised = r.amount + (r.raise ? r.raise.amount * raisesBy(r, day) : 0);
  return money2(r.raise?.upTo != null ? Math.min(raised, Math.max(r.raise.upTo, r.amount)) : raised);
}

/** What they're paid on a day, or null when no rate applies yet */
export function payOn(rates: Rate[], day: DayKey): { amount: number; currency: string; per: RatePer } | null {
  const r = rateOn(rates, day);
  return r ? { amount: amountOn(r, day), currency: r.currency, per: r.per } : null;
}

/** The next raise after `day` (when, and to how much), or null: no raise, at the ceiling, or a new rate comes first */
export function nextRaise(rates: Rate[], day: DayKey): { on: DayKey; amount: number; currency: string; per: RatePer } | null {
  const r = rateOn(rates, day);
  if (!r?.raise) return null;
  if (r.raise.upTo != null && amountOn(r, day) >= r.raise.upTo) return null;
  const k = raisesBy(r, day) + 1;
  const on =
    r.raise.unit === "month" ? addMonthsToKey(r.from, k * r.raise.every) : addDaysToKey(r.from, 7 * k * r.raise.every);
  const later = rates.find((x) => x.from > day);
  if (later && later.from <= on) return null;
  return { on, amount: amountOn(r, on), currency: r.currency, per: r.per };
}

/** A week's worth of a rate: a monthly rate is spread over the year (x 12 / 52) */
export function weeklyEquivalent(p: { amount: number; per: RatePer }): number {
  return p.per === "week" ? p.amount : (p.amount * 12) / 52;
}

/** What a week's overdue percent takes off: that percent of a week's pay, at the rate in force on the week's first day */
export function weekMoney(rates: Rate[], weekStart: DayKey, percent: number): { amount: number; currency: string } | null {
  const p = payOn(rates, weekStart);
  if (!p || percent <= 0) return null;
  return { amount: money2((weeklyEquivalent(p) * percent) / 100), currency: p.currency };
}

/** The first payday on or after `day` under one rate, or null when it has none */
function paydayFrom(r: Rate, day: DayKey): DayKey | null {
  if (!r.payDays.length) return null;
  if (r.per === "week") return addDaysToKey(day, (r.payDays[0] - weekdayOf(day) + 7) % 7);
  for (let m = 0; m < 3; m++) {
    const [y, mo] = addMonthsToKey(`${day.slice(0, 7)}-01`, m).split("-").map(Number);
    for (const d of r.payDays) {
      // A day past the month's end is paid on its last day
      const key = keyOfParts(y, mo, Math.min(d, daysIn(y, mo)));
      if (key >= day) return key;
    }
  }
  return null;
}

export interface Payday {
  day: DayKey;
  /** One payment before anything comes off: a monthly rate splits evenly over its paydays */
  amount: number;
  currency: string;
}

/** The next payday on or after `day`, with what it pays */
export function nextPayday(rates: Rate[], day: DayKey): Payday | null {
  const r = rateOn(rates, day);
  if (!r) return null;
  const on = paydayFrom(r, day);
  if (!on) return null;
  const at = rateOn(rates, on)!;
  const split = at.per === "month" ? Math.max(1, at.payDays.length) : 1;
  return { day: on, amount: money2(amountOn(at, on) / split), currency: at.currency };
}

/** The payday before `day` (strictly earlier), or null when there is none in the last two months */
export function previousPayday(rates: Rate[], day: DayKey): DayKey | null {
  for (let i = 1; i <= 62; i++) {
    const d = addDaysToKey(day, -i);
    const r = rateOn(rates, d);
    if (!r) return null;
    if (paydayFrom(r, d) === d) return d;
  }
  return null;
}

/** The payday a week's overdue amount comes off: the first one after the week ends */
export function paydayForWeek(rates: Rate[], weekStart: DayKey): DayKey | null {
  return nextPayday(rates, addDaysToKey(weekStart, 7))?.day ?? null;
}

/** What comes off one payday: every week whose overdue amount lands on it */
export function overdueForPayday(
  rates: Rate[],
  payday: DayKey,
  weeks: { weekStart: DayKey; percent: number }[]
): { amount: number; currency: string | null; weeks: DayKey[] } {
  let amount = 0;
  let currency: string | null = null;
  const hit: DayKey[] = [];
  for (const w of weeks) {
    if (w.percent <= 0 || paydayForWeek(rates, w.weekStart) !== payday) continue;
    const m = weekMoney(rates, w.weekStart, w.percent);
    if (!m) continue;
    amount += m.amount;
    currency = m.currency;
    hit.push(w.weekStart);
  }
  return { amount: money2(amount), currency, weeks: hit };
}

/**
 * The weeks a payday covers: those whose overdue amount comes off it (the
 * weeks that ended since the payday before). First days, oldest first; empty
 * when no week ends between two paydays.
 */
export function weeksForPayday(rates: Rate[], payday: DayKey, weekStartsOn: number): DayKey[] {
  const out: DayKey[] = [];
  // A month between paydays at most, so ten weeks back is plenty
  for (let w = weekStartOf(addDaysToKey(payday, -70), weekStartsOn); addDaysToKey(w, 7) <= payday; w = addDaysToKey(w, 7)) {
    if (paydayForWeek(rates, w) === payday) out.push(w);
  }
  return out;
}

/** Every payday from `from` to `to`, both included, oldest first (at most `max`, keeping the latest) */
export function paydaysBetween(rates: Rate[], from: DayKey, to: DayKey, max = 120): DayKey[] {
  const out: DayKey[] = [];
  let d = from;
  // A rate starting later can bring the first payday; jump to it
  for (let guard = 0; d <= to && guard < 5000; guard++) {
    const p = nextPayday(rates, d);
    if (!p) {
      const later = rates.find((r) => r.from > d);
      if (!later) break;
      d = later.from;
      continue;
    }
    if (p.day > to) break;
    out.push(p.day);
    d = addDaysToKey(p.day, 1);
  }
  return out.slice(-max);
}

function ordinal(n: number): string {
  if (n >= 31) return "last day";
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

// Spanish paydays: "los lunes", "el 1 y el 15", "el último día"
const WEEKDAYS_PLURAL_ES = ["los domingos", "los lunes", "los martes", "los miércoles", "los jueves", "los viernes", "los sábados"];

/** "the 1st and 15th", "the last day", "Mondays" (Spanish: "el 1 y el 15", "el último día", "los lunes") */
export function paydaysWords(r: Pick<Rate, "per" | "payDays">, lang: Lang = "en"): string {
  if (!r.payDays.length) return "";
  if (lang === "es") {
    if (r.per === "week") return WEEKDAYS_PLURAL_ES[r.payDays[0]];
    return listOf("es", r.payDays.map((d) => (d >= 31 ? "el último día" : `el ${d}`)));
  }
  if (r.per === "week") return `${WEEKDAY_NAMES[r.payDays[0]]}s`;
  const parts = r.payDays.map(ordinal);
  return `the ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}`;
}

/** "$800.00 a month, +$50.00 every month up to $1,600.00, paid on the 1st and 15th" (`lang`: the creator's words) */
export function rateWords(r: Rate, lang: Lang = "en"): string {
  const t = translator(lang);
  const amount = money(r.amount, r.currency);
  const parts = [r.per === "month" ? t("{amount} a month", { amount }) : t("{amount} a week", { amount })];
  if (r.raise) {
    const n = r.raise.every;
    const every =
      r.raise.unit === "month"
        ? n === 1
          ? t("every month")
          : t("every {n} months", { n })
        : n === 1
          ? t("every week")
          : t("every {n} weeks", { n });
    const step = money(r.raise.amount, r.currency);
    parts.push(
      r.raise.upTo != null
        ? t("+{amount} {every} up to {max}", { amount: step, every, max: money(r.raise.upTo, r.currency) })
        : t("+{amount} {every}", { amount: step, every })
    );
  }
  const days = paydaysWords(r, lang);
  if (days) parts.push(t("paid on {days}", { days }));
  return parts.join(", ");
}

export function fmtPercent(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(1).replace(/\.0$/, "")}%`;
}

/** Plain words for one step: "Overdue", "1 week overdue", "2 weeks or more overdue" (`lang`: the creator's words) */
export function stepLabel(step: number, rules: Pick<Accountability, "steps" | "repeatLast">, lang: Lang = "en"): string {
  const t = translator(lang);
  const last = step === rules.steps.length - 1 && rules.repeatLast;
  if (step === 0) return last ? t("Overdue, every week") : t("Overdue");
  if (step === 1) return last ? t("1 week or more overdue") : t("1 week overdue");
  return last ? t("{n} weeks or more overdue", { n: step }) : t("{n} weeks overdue", { n: step });
}

/** How late a strike was, in words: "late", "a week late", "3 weeks late" (`lang`: the creator's words) */
export function lateWords(weeksLate: number, lang: Lang = "en"): string {
  const t = translator(lang);
  if (weeksLate === 0) return t("overdue");
  return weeksLate === 1 ? t("a week overdue") : t("{n} weeks overdue", { n: weeksLate });
}
