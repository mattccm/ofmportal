"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel, Pill } from "@/components/creators/people-ui";
import { formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { customsWords, fmtPercent, money, type Customs } from "@/lib/accountability";
import type { CustomRow, CustomTotals } from "@/lib/customs-server";

export interface CustomsData {
  customs: CustomRow[];
  totals: CustomTotals;
}

const cents = (n: number, currency: string) => money(n / 100, currency);

/** "2.5 days", "5 hours" */
export function durationWords(days: number): string {
  if (days < 1) {
    const h = Math.max(1, Math.round(days * 24));
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const d = Math.round(days * 10) / 10;
  return `${d} day${d === 1 ? "" : "s"}`;
}

export function sumWords(byCurrency: Record<string, number>): string {
  const parts = Object.entries(byCurrency)
    .filter(([, v]) => v > 0)
    .map(([c, v]) => cents(v, c));
  return parts.length ? parts.join(" + ") : "Nothing";
}

/**
 * The custom-request clause on a creator's profile: each custom, how fast it
 * came in, what it sold for and their share. Staff with creators.contract set
 * sale prices and mark customs paid.
 */
export function CustomsView({
  creatorId,
  terms,
  data,
  canEdit,
  onChange,
}: {
  creatorId: string;
  terms: Customs;
  data: CustomsData | null;
  canEdit: boolean;
  onChange: () => void;
}) {
  const tz = useViewerTimeZone();
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  if (!data) return <Panel className="h-24 animate-pulse">{null}</Panel>;
  const owedRows = data.customs.filter((r) => r.requestId && r.deliveredAt && r.salePriceCents != null && !r.paidAt);

  const savePrice = async (r: CustomRow) => {
    if (!r.requestId) return;
    const raw = (prices[r.requestId] ?? "").trim();
    const value = raw === "" ? null : Number(raw);
    if (value !== null && !(value > 0)) {
      toast.error("Enter what it sold for as a number");
      return;
    }
    setBusy(r.requestId);
    try {
      const res = await fetch(`/api/creators/${creatorId}/customs/${r.requestId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salePrice: value, currency: r.currency || terms.currency }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error || "The price couldn't be saved");
      setPrices((p) => {
        const next = { ...p };
        delete next[r.requestId!];
        return next;
      });
      toast.success(value === null ? "Price cleared" : "Price saved");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The price couldn't be saved");
    } finally {
      setBusy(null);
    }
  };

  const markPaid = async (requestIds: string[], paid: boolean) => {
    setBusy(requestIds.length === 1 ? requestIds[0] : "all");
    try {
      const res = await fetch(`/api/creators/${creatorId}/customs`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestIds, paid }),
      });
      if (!res.ok) throw new Error();
      toast.success(paid ? "Marked paid" : "Marked not paid");
      onChange();
    } catch {
      toast.error("That couldn't be saved. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel className="space-y-5">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
        <div>
          <dt className="text-[13px] text-ink-2">Owed for customs</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{sumWords(data.totals.owed)}</dd>
          <dd className="text-[13px] text-ink-2">added to the next payday</dd>
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">Paid for customs</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{sumWords(data.totals.paid)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">Need a sale price</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{data.totals.unpriced || "None"}</dd>
        </div>
      </dl>

      {data.customs.length === 0 ? (
        <p className="text-sm text-ink-2">
          No custom requests yet. Their customs show here with how fast they came in and what they earn.
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {data.customs.map((r) => {
            const key = r.requestId ?? r.saleId ?? r.title;
            const typed = r.requestId ? prices[r.requestId] : undefined;
            const editing = typed !== undefined;
            return (
              <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-[240px]">
                  {r.requestId ? (
                    <Link href={`/dashboard/requests/${r.requestId}`} className="font-medium text-ink hover:underline">
                      {r.title}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">{r.title}</span>
                  )}
                  <p className="text-[13px] text-ink-2">
                    {r.deliveredAt
                      ? `delivered in ${durationWords(r.days)} · earns ${fmtPercent(r.percent)}`
                      : r.status
                        ? r.nextDeadline
                          ? `not in yet · ${fmtPercent(r.percent)} if submitted by ${formatStamp(r.nextDeadline, tz)}`
                          : `not in yet · ${fmtPercent(r.percent)} now`
                        : "request deleted"}
                  </p>
                </div>
                {canEdit && r.requestId && !r.paidAt ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      inputMode="decimal"
                      className="h-9 w-28"
                      aria-label={`What ${r.title} sold for, ${r.currency}`}
                      placeholder="Sale price"
                      value={editing ? typed : r.salePriceCents != null ? String(r.salePriceCents / 100) : ""}
                      onChange={(e) => setPrices((p) => ({ ...p, [r.requestId!]: e.target.value.replace(/[^\d.]/g, "") }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && editing) void savePrice(r);
                      }}
                    />
                    {editing && (
                      <Button size="sm" variant="outline" disabled={busy === r.requestId} onClick={() => void savePrice(r)}>
                        {busy === r.requestId && <Loader2 className="animate-spin" aria-hidden="true" />}
                        Save
                      </Button>
                    )}
                  </div>
                ) : r.salePriceCents != null ? (
                  <span className="text-sm tabular-nums text-ink-2">sold for {cents(r.salePriceCents, r.currency)}</span>
                ) : null}
                <span className="min-w-[88px] text-right text-sm font-semibold tabular-nums text-ink">
                  {r.payCents != null ? cents(r.payCents, r.currency) : "–"}
                </span>
                {r.paidAt ? (
                  <Pill tone="quiet">Paid</Pill>
                ) : r.deliveredAt && r.salePriceCents != null ? (
                  <Pill tone="neutral">To pay</Pill>
                ) : null}
                {canEdit && r.requestId && r.deliveredAt && r.salePriceCents != null && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === r.requestId}
                    onClick={() => void markPaid([r.requestId!], !r.paidAt)}
                  >
                    {r.paidAt ? "Not paid" : "Mark paid"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && owedRows.length > 1 && (
        <Button size="sm" variant="outline" disabled={busy === "all"} onClick={() => void markPaid(owedRows.map((r) => r.requestId!), true)}>
          Mark all {owedRows.length} paid
        </Button>
      )}

      <p className="text-[13px] text-ink-2">
        Their share of each sale: {customsWords(terms)}. Delivery time runs from when the request is sent to when they submit
        it; marking a custom paid keeps its share and amount as they are.
      </p>
    </Panel>
  );
}
