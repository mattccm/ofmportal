/**
 * Server side of the overdue ticker (rules in src/lib/accountability.ts).
 *
 * settleStrikes() writes down every strike that happened since the creator was
 * last settled. Each strike moment is looked at once: the hourly cron (and any
 * page that shows a ticker) settles up to "now", so a task is judged by how it
 * stood within the hour of its mark. That keeps a week's figure fixed even if
 * the request is later sent back, resubmitted or deleted.
 *
 *   still owed (to do, started, sent back)  → counts
 *   delivered after the mark                → counts (it was still owed then)
 *   delivered before it, drafts, cancelled  → doesn't
 *
 * A first settle after the ticker is turned on (or its start day moved
 * earlier) looks back to the start day using each request as it stands now.
 */

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  addDaysToKey,
  dayKeyOf,
  dayKeyToDate,
  daysBetweenKeys,
  endOfDayIn,
  localDay,
  safeTimeZone,
  todayIn,
  zonedTimeToInstant,
  type DayKey,
} from "@/lib/due";
import { isAwaitingCreator } from "@/lib/request-status";
import {
  activeRules,
  gaveNotice,
  readContract,
  stepFor,
  strikeDay,
  weekFigure,
  weekStartOf,
  type Accountability,
  type CreatorContract,
  type StrikeLike,
  type WeekFigure,
} from "@/lib/accountability";

const DELIVERED = ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "ARCHIVED"];
const NEVER = ["DRAFT", "CANCELLED"];
/** Ten years of weekly marks is plenty; stops a bad due date looping */
const MAX_WEEKS = 520;

export interface StrikeRow extends StrikeLike {
  weekOf: DayKey;
  dueOn: DayKey;
  waivedAt: string | null;
  waivedByName: string | null;
  waivedNote: string | null;
}

/** Midnight at the start of a day in the creator's time zone */
function startOfDayIn(day: DayKey, tz: string): Date {
  return zonedTimeToInstant(day, 0, 0, 0, tz);
}

/**
 * Write down this creator's strikes up to `now`. Returns how many were new.
 * Safe to call from anywhere, any number of times: a claim on
 * strikesSettledAt stops two callers judging the same moments.
 */
export async function settleStrikes(creatorId: string, now: Date = new Date()): Promise<number> {
  const creator = await db.creator.findUnique({
    where: { id: creatorId },
    select: { id: true, agencyId: true, timezone: true, contract: true, strikesSettledAt: true },
  });
  if (!creator) return 0;
  const rules = activeRules(creator.contract);
  if (!rules) return 0;
  const tz = safeTimeZone(creator.timezone);

  const startMoment = startOfDayIn(rules.startsOn, tz);
  const from = creator.strikesSettledAt && creator.strikesSettledAt > startMoment ? creator.strikesSettledAt : startMoment;
  if (from >= now) return 0;

  const requests = await db.contentRequest.findMany({
    where: {
      creatorId,
      status: { notIn: NEVER as never[] },
      dueDate: { not: null, lte: now },
      OR: [
        { status: { in: ["PENDING", "IN_PROGRESS", "NEEDS_REVISION"] } },
        { submittedAt: { gt: from } },
        { submittedAt: null, reviewedAt: { gt: from } },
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
  });

  const rows: Prisma.OverdueStrikeCreateManyInput[] = [];
  for (const r of requests) {
    const due = dayKeyOf(r.dueOn) ?? (r.dueDate ? localDay(r.dueDate, tz) : null);
    if (!due) continue;
    if (!gaveNotice(localDay(r.sentAt ?? r.createdAt, tz), due, rules.minNoticeDays)) continue;
    const awaiting = isAwaitingCreator(r.status);
    const deliveredAt = DELIVERED.includes(r.status) ? (r.submittedAt ?? r.reviewedAt) : null;
    if (!awaiting && !deliveredAt) continue;

    // Skip straight to the first mark after `from`
    const sinceDue = daysBetweenKeys(due, localDay(from, tz));
    const first = Math.max(0, Math.floor(sinceDue / 7) - 1);
    for (let k = first; k < MAX_WEEKS; k++) {
      const mark = endOfDayIn(addDaysToKey(due, 7 * k), tz);
      if (mark > now) break;
      if (mark <= from) continue;
      if (!awaiting && !(deliveredAt! > mark)) break;
      const step = stepFor(k, rules);
      if (step === null) break;
      const day = strikeDay(due, k);
      if (day < rules.startsOn) continue;
      rows.push({
        agencyId: creator.agencyId,
        creatorId,
        requestId: r.id,
        requestTitle: r.title,
        dueOn: dayKeyToDate(due),
        day: dayKeyToDate(day),
        weekOf: dayKeyToDate(weekStartOf(day, rules.weekStartsOn)),
        weeksLate: k,
        step,
        percent: rules.steps[step].percent,
        weekLimit: rules.steps[step].maxTasks,
      });
    }
  }

  return db.$transaction(async (tx) => {
    const claimed = await tx.creator.updateMany({
      where: { id: creatorId, strikesSettledAt: creator.strikesSettledAt },
      data: { strikesSettledAt: now },
    });
    if (!claimed.count) return 0;
    if (!rows.length) return 0;
    const made = await tx.overdueStrike.createMany({ data: rows, skipDuplicates: true });
    return made.count;
  });
}

/** Settle every creator with an overdue ticker (the hourly cron) */
export async function settleAllStrikes(now: Date = new Date()): Promise<{ creators: number; strikes: number }> {
  const creators = await db.creator.findMany({
    where: { archivedAt: null, contract: { not: Prisma.DbNull } },
    select: { id: true, contract: true },
  });
  let n = 0;
  let strikes = 0;
  for (const c of creators) {
    if (!activeRules(c.contract)) continue;
    n++;
    try {
      strikes += await settleStrikes(c.id, now);
    } catch (e) {
      console.error(`[overdue-strikes] settling ${c.id} failed`, e);
    }
  }
  return { creators: n, strikes };
}

// ---------- reading a ticker ----------

export interface OpenLate {
  requestId: string;
  title: string;
  dueOn: DayKey;
  /** Whole weeks overdue so far (0 = less than a week) */
  weeksLate: number;
  /** When it next counts, and how much, if it stays late */
  nextOn: DayKey | null;
  nextPercent: number | null;
}

export interface DueSoon {
  requestId: string;
  title: string;
  dueOn: DayKey;
  /** What it takes off on the day after it's due, if it's late */
  percent: number;
}

export interface Ticker {
  contract: CreatorContract;
  rules: Accountability;
  timeZone: string;
  today: DayKey;
  thisWeek: WeekFigure<StrikeRow>;
  /** Earlier weeks with strikes, newest first */
  earlier: WeekFigure<StrikeRow>[];
  /** Requests overdue right now that still count */
  openLate: OpenLate[];
  /** Counted requests due in the next 7 days */
  dueSoon: DueSoon[];
}

/** A creator's ticker, settled up to now. Null when they have none. */
export async function loadTicker(creatorId: string, opts: { weeks?: number; now?: Date } = {}): Promise<Ticker | null> {
  const now = opts.now ?? new Date();
  await settleStrikes(creatorId, now).catch((e) => console.error("[overdue-strikes] settle on read failed", e));

  const creator = await db.creator.findUnique({ where: { id: creatorId }, select: { timezone: true, contract: true } });
  if (!creator) return null;
  const contract = readContract(creator.contract);
  const rules = activeRules(creator.contract);
  if (!contract || !rules) return null;
  const tz = safeTimeZone(creator.timezone);
  const today = todayIn(tz, now);
  const thisWeekStart = weekStartOf(today, rules.weekStartsOn);
  const oldest = addDaysToKey(thisWeekStart, -7 * Math.max(0, (opts.weeks ?? 8) - 1));

  const [strikes, open] = await Promise.all([
    db.overdueStrike.findMany({
      where: { creatorId, weekOf: { gte: dayKeyToDate(oldest) }, day: { gte: dayKeyToDate(rules.startsOn) } },
      orderBy: [{ day: "asc" }],
    }),
    db.contentRequest.findMany({
      where: { creatorId, status: { in: ["PENDING", "IN_PROGRESS", "NEEDS_REVISION"] }, dueDate: { not: null } },
      select: { id: true, title: true, dueOn: true, dueDate: true, createdAt: true, sentAt: true },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const rows: StrikeRow[] = strikes.map((s) => ({
    id: s.id,
    requestId: s.requestId,
    requestTitle: s.requestTitle,
    dueOn: dayKeyOf(s.dueOn)!,
    day: dayKeyOf(s.day)!,
    weekOf: dayKeyOf(s.weekOf)!,
    weeksLate: s.weeksLate,
    step: s.step,
    percent: s.percent,
    weekLimit: s.weekLimit,
    waived: !!s.waivedAt,
    waivedAt: s.waivedAt ? s.waivedAt.toISOString() : null,
    waivedByName: s.waivedByName,
    waivedNote: s.waivedNote,
  }));

  const byWeek = new Map<DayKey, StrikeRow[]>();
  for (const r of rows) byWeek.set(r.weekOf, [...(byWeek.get(r.weekOf) ?? []), r]);
  const thisWeek = weekFigure(thisWeekStart, byWeek.get(thisWeekStart) ?? [], rules.capPercent);
  const earlier = [...byWeek.entries()]
    .filter(([w]) => w < thisWeekStart)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([w, list]) => weekFigure(w, list, rules.capPercent));

  const openLate: OpenLate[] = [];
  const dueSoon: DueSoon[] = [];
  for (const r of open) {
    const due = dayKeyOf(r.dueOn) ?? localDay(r.dueDate!, tz);
    if (!gaveNotice(localDay(r.sentAt ?? r.createdAt, tz), due, rules.minNoticeDays)) continue;
    const d = daysBetweenKeys(due, today);
    if (d >= 1) {
      // Marks passed so far (the ends of due, due+7, due+14 ...); k is the next one
      const k = Math.floor((d - 1) / 7) + 1;
      const step = stepFor(k, rules);
      openLate.push({
        requestId: r.id,
        title: r.title,
        dueOn: due,
        weeksLate: k - 1,
        nextOn: step === null ? null : strikeDay(due, k),
        nextPercent: step === null ? null : rules.steps[step].percent,
      });
    } else if (daysBetweenKeys(today, due) <= 7 && strikeDay(due, 0) >= rules.startsOn) {
      dueSoon.push({ requestId: r.id, title: r.title, dueOn: due, percent: rules.steps[0]?.percent ?? 0 });
    }
  }

  return { contract, rules, timeZone: tz, today, thisWeek, earlier, openLate, dueSoon };
}

/** This week's figure for many creators at once (the creators list). Settles none. */
export async function weekFiguresFor(
  creators: Array<{ id: string; timezone: string | null; contract: unknown }>,
  now: Date = new Date()
): Promise<Map<string, { percent: number; strikes: number; capped: boolean }>> {
  const out = new Map<string, { percent: number; strikes: number; capped: boolean }>();
  const withRules = creators
    .map((c) => ({ c, rules: activeRules(c.contract) }))
    .filter((x): x is { c: (typeof creators)[number]; rules: Accountability } => !!x.rules);
  if (!withRules.length) return out;
  const weekOf = new Map(
    withRules.map(({ c, rules }) => [c.id, weekStartOf(todayIn(safeTimeZone(c.timezone), now), rules.weekStartsOn)])
  );
  const strikes = await db.overdueStrike.findMany({
    where: { OR: withRules.map(({ c }) => ({ creatorId: c.id, weekOf: dayKeyToDate(weekOf.get(c.id)!) })) },
  });
  for (const { c, rules } of withRules) {
    const mine: StrikeLike[] = strikes
      .filter((s) => s.creatorId === c.id && dayKeyOf(s.day)! >= rules.startsOn)
      .map((s) => ({
        id: s.id,
        requestId: s.requestId,
        requestTitle: s.requestTitle,
        day: dayKeyOf(s.day)!,
        weeksLate: s.weeksLate,
        step: s.step,
        percent: s.percent,
        weekLimit: s.weekLimit,
        waived: !!s.waivedAt,
      }));
    const f = weekFigure(weekOf.get(c.id)!, mine, rules.capPercent);
    out.set(c.id, { percent: f.percent, strikes: f.strikes.filter((s) => s.counted).length, capped: f.capped });
  }
  return out;
}

export function startOfDayForTests(day: DayKey, tz: string): Date {
  return startOfDayIn(day, tz);
}
