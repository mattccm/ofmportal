/**
 * Commission creators' payouts (CreatorPayout) and the payslip screenshots
 * they come from. Rules for the split live in src/lib/accountability.ts.
 */

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dayKeyOf, type DayKey } from "@/lib/due";
import { requestWhere, type Access } from "@/lib/access/server";
import type { Commission, PayoutStatus } from "@/lib/accountability";

export interface PayoutRow {
  id: string;
  uploadId: string | null;
  /** The payslip request it came from, when it has one */
  requestId: string | null;
  receivedOn: DayKey;
  amountCents: number;
  currency: string;
  reference: string | null;
  percent: number;
  commissionCents: number;
  status: PayoutStatus;
  invoiceNumber: string | null;
  invoicedAt: string | null;
  paidAt: string | null;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface PayslipUpload {
  id: string;
  requestId: string;
  requestTitle: string;
  fileName: string;
  fileType: string;
  uploadedAt: string | null;
}

export const PAYOUT_SELECT = {
  id: true,
  uploadId: true,
  upload: { select: { requestId: true } },
  receivedOn: true,
  amountCents: true,
  currency: true,
  reference: true,
  percent: true,
  commissionCents: true,
  status: true,
  invoiceNumber: true,
  invoicedAt: true,
  paidAt: true,
  note: true,
  createdByName: true,
  createdAt: true,
} satisfies Prisma.CreatorPayoutSelect;

type PayoutRecord = Prisma.CreatorPayoutGetPayload<{ select: typeof PAYOUT_SELECT }>;

export function toPayoutRow(p: PayoutRecord): PayoutRow {
  return {
    id: p.id,
    uploadId: p.uploadId,
    requestId: p.upload?.requestId ?? null,
    receivedOn: dayKeyOf(p.receivedOn)!,
    amountCents: p.amountCents,
    currency: p.currency,
    reference: p.reference,
    percent: p.percent,
    commissionCents: p.commissionCents,
    status: (["open", "invoiced", "paid"].includes(p.status) ? p.status : "open") as PayoutStatus,
    invoiceNumber: p.invoiceNumber,
    invoicedAt: p.invoicedAt ? p.invoicedAt.toISOString() : null,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    note: p.note,
    createdByName: p.createdByName,
    createdAt: p.createdAt.toISOString(),
  };
}

/** Which requests count as this creator's payslip task */
export function payslipRequestWhere(commission: Commission | null): Prisma.ContentRequestWhereInput {
  if (commission?.payslipTemplateId) return { templateId: commission.payslipTemplateId };
  return {
    OR: [
      { title: { contains: "payslip", mode: "insensitive" } },
      { template: { name: { contains: "payslip", mode: "insensitive" } } },
    ],
  };
}

/** Payslip screenshots this creator uploaded that aren't a payout yet, newest first */
export async function unrecordedPayslips(
  access: Access,
  creatorId: string,
  commission: Commission | null
): Promise<PayslipUpload[]> {
  const uploads = await db.upload.findMany({
    where: {
      creatorId,
      uploadStatus: "COMPLETED",
      payout: null,
      request: { AND: [requestWhere(access), payslipRequestWhere(commission), { status: { notIn: ["CANCELLED", "DRAFT"] } }] },
    },
    select: {
      id: true,
      requestId: true,
      originalName: true,
      fileName: true,
      fileType: true,
      uploadedAt: true,
      createdAt: true,
      request: { select: { title: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return uploads.map((u) => ({
    id: u.id,
    requestId: u.requestId,
    requestTitle: u.request.title,
    fileName: u.originalName || u.fileName,
    fileType: u.fileType,
    uploadedAt: (u.uploadedAt ?? u.createdAt).toISOString(),
  }));
}

export interface PayoutTotals {
  /** Commission not invoiced yet, per currency (cents) */
  toInvoice: Record<string, number>;
  /** Invoiced, not paid */
  invoiced: Record<string, number>;
  paid: Record<string, number>;
}

export function payoutTotals(rows: Pick<PayoutRow, "status" | "currency" | "commissionCents">[]): PayoutTotals {
  const t: PayoutTotals = { toInvoice: {}, invoiced: {}, paid: {} };
  for (const r of rows) {
    const bucket = r.status === "open" ? t.toInvoice : r.status === "invoiced" ? t.invoiced : t.paid;
    bucket[r.currency] = (bucket[r.currency] ?? 0) + r.commissionCents;
  }
  return t;
}

/** Commission still to invoice for many creators (the creators list), per currency */
export async function toInvoiceFor(creatorIds: string[]): Promise<Map<string, Record<string, number>>> {
  const out = new Map<string, Record<string, number>>();
  if (!creatorIds.length) return out;
  const rows = await db.creatorPayout.groupBy({
    by: ["creatorId", "currency"],
    where: { creatorId: { in: creatorIds }, status: "open" },
    _sum: { commissionCents: true },
  });
  for (const r of rows) {
    const m = out.get(r.creatorId) ?? {};
    m[r.currency] = (m[r.currency] ?? 0) + (r._sum.commissionCents ?? 0);
    out.set(r.creatorId, m);
  }
  return out;
}
