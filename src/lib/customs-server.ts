/**
 * The custom-request clause: a creator's custom requests, what each sold for
 * (CustomSale) and the share they earn by how fast they delivered it
 * (rules in src/lib/accountability.ts).
 */

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requestWhere, type Access } from "@/lib/access/server";
import {
  commissionCents,
  customSteps,
  customTier,
  isCustomRequest,
  readContract,
  type CustomPayStep,
  type Customs,
} from "@/lib/accountability";

const DELIVERED = ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "ARCHIVED"];

export interface CustomRow {
  requestId: string | null;
  saleId: string | null;
  title: string;
  status: string | null;
  sentAt: string;
  deliveredAt: string | null;
  /** Days from sent to delivered (to now while it's open) */
  days: number;
  /** The share it earns (or earned, once paid) */
  percent: number;
  /** While it's open: the moment it drops to the next share */
  nextDeadline: string | null;
  salePriceCents: number | null;
  currency: string;
  /** Their pay for it: the share of the sale price (kept as it was once paid) */
  payCents: number | null;
  paidAt: string | null;
  note: string | null;
}

/** Which requests count as this creator's customs */
export function customRequestWhere(customs: Customs | null): Prisma.ContentRequestWhereInput {
  if (customs?.templateId) return { templateId: customs.templateId };
  return {
    OR: [
      { title: { contains: "custom", mode: "insensitive" } },
      { template: { name: { contains: "custom", mode: "insensitive" } } },
    ],
  };
}

/** When a request was delivered: its submission, or approval for one approved without a submit */
export function deliveredAtOf(r: { status: string; submittedAt: Date | null; reviewedAt: Date | null }): Date | null {
  if (!DELIVERED.includes(r.status)) return null;
  return r.submittedAt ?? r.reviewedAt ?? null;
}

/**
 * A creator's customs, newest first. `access` limits them to requests the
 * viewer can see (staff); null is the creator themself.
 */
export async function loadCustoms(
  access: Access | null,
  creatorId: string,
  customs: Customs,
  now: Date = new Date(),
  take = 50
): Promise<CustomRow[]> {
  const [requests, orphans] = await Promise.all([
    db.contentRequest.findMany({
      where: {
        AND: [
          { creatorId, status: { notIn: ["DRAFT", "CANCELLED"] } },
          customRequestWhere(customs),
          ...(access ? [requestWhere(access)] : []),
        ],
      },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        submittedAt: true,
        reviewedAt: true,
        customSale: true,
      },
      orderBy: { createdAt: "desc" },
      take,
    }),
    // Sales whose request was deleted still count for pay
    db.customSale.findMany({ where: { creatorId, requestId: null }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  const rows: CustomRow[] = requests.map((r) => {
    const delivered = deliveredAtOf(r);
    const sale = r.customSale;
    const sentAt = sale?.sentAt ?? r.createdAt;
    const t = customTier(customs, sentAt, delivered, now);
    const paid = !!sale?.paidAt;
    const percent = paid && sale?.paidPercent != null ? sale.paidPercent : t.percent;
    return {
      requestId: r.id,
      saleId: sale?.id ?? null,
      title: r.title,
      status: r.status,
      sentAt: sentAt.toISOString(),
      deliveredAt: delivered ? delivered.toISOString() : null,
      days: t.days,
      percent,
      nextDeadline: t.nextDeadline,
      salePriceCents: sale?.salePriceCents ?? null,
      currency: sale?.currency ?? customs.currency,
      payCents: sale ? (paid && sale.paidCents != null ? sale.paidCents : commissionCents(sale.salePriceCents, percent)) : null,
      paidAt: sale?.paidAt ? sale.paidAt.toISOString() : null,
      note: sale?.note ?? null,
    };
  });
  for (const s of orphans) {
    rows.push({
      requestId: null,
      saleId: s.id,
      title: s.requestTitle,
      status: null,
      sentAt: s.createdAt.toISOString(),
      deliveredAt: null,
      days: 0,
      percent: s.paidPercent ?? 0,
      nextDeadline: null,
      salePriceCents: s.salePriceCents,
      currency: s.currency,
      payCents: s.paidCents ?? null,
      paidAt: s.paidAt ? s.paidAt.toISOString() : null,
      note: s.note,
    });
  }
  return rows;
}

export interface CustomTotals {
  /** Delivered, priced and not paid yet, per currency (cents) */
  owed: Record<string, number>;
  paid: Record<string, number>;
  /** Customs still to price (delivered with no sale price) */
  unpriced: number;
}

export function customTotals(rows: CustomRow[]): CustomTotals {
  const t: CustomTotals = { owed: {}, paid: {}, unpriced: 0 };
  for (const r of rows) {
    if (r.salePriceCents == null) {
      if (r.deliveredAt) t.unpriced++;
      continue;
    }
    if (r.paidAt) t.paid[r.currency] = (t.paid[r.currency] ?? 0) + (r.payCents ?? 0);
    else if (r.deliveredAt) t.owed[r.currency] = (t.owed[r.currency] ?? 0) + (r.payCents ?? 0);
  }
  return t;
}

export interface CustomPay {
  salePriceCents: number | null;
  currency: string;
  sentAt: string;
  deliveredAt: string | null;
  /** Each step: its share, their pay at it (with a sale price) and when it ends */
  steps: CustomPayStep[];
  /** The step that applies now, or applied when they delivered */
  current: number;
  /** What they earned, once delivered and priced (as paid, once paid) */
  earnedCents: number | null;
  paid: boolean;
}

/**
 * A request's custom pay under its creator's clause, or null when the
 * creator has no clause or the request isn't one of their customs.
 */
export async function customPayFor(requestId: string, now: Date = new Date()): Promise<CustomPay | null> {
  const r = await db.contentRequest.findUnique({
    where: { id: requestId },
    select: {
      title: true,
      templateId: true,
      status: true,
      createdAt: true,
      submittedAt: true,
      reviewedAt: true,
      template: { select: { name: true } },
      creator: { select: { contract: true } },
      customSale: true,
    },
  });
  if (!r) return null;
  const customs = readContract(r.creator.contract)?.customs;
  if (!customs || !isCustomRequest(customs, { templateId: r.templateId, templateName: r.template?.name, title: r.title })) {
    return null;
  }
  const sale = r.customSale;
  const sentAt = sale?.sentAt ?? r.createdAt;
  const delivered = deliveredAtOf(r);
  const t = customTier(customs, sentAt, delivered, now);
  const paid = !!sale?.paidAt;
  return {
    salePriceCents: sale?.salePriceCents ?? null,
    currency: sale?.currency ?? customs.currency,
    sentAt: sentAt.toISOString(),
    deliveredAt: delivered ? delivered.toISOString() : null,
    steps: customSteps(customs, sentAt, sale?.salePriceCents ?? null),
    current: t.tier,
    earnedCents:
      delivered && sale ? (paid && sale.paidCents != null ? sale.paidCents : commissionCents(sale.salePriceCents, t.percent)) : null,
    paid,
  };
}
