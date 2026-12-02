"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatStamp, useViewerTimeZone } from "@/components/title-wall";
import { fmtPercent, money } from "@/lib/accountability";
import type { CustomPay } from "@/lib/customs-server";
import { cn } from "@/lib/utils";

const cents = (n: number, c: string) => money(n / 100, c);

function took(fromIso: string, toIso: string): string {
  const days = (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 86_400_000;
  if (days < 1) {
    const h = Math.max(1, Math.round(days * 24));
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const d = Math.round(days * 10) / 10;
  return `${d} day${d === 1 ? "" : "s"}`;
}

/**
 * A custom request's pay on the staff request page: the sale price (set here
 * by whoever can set contracts) and what the creator earns at each delivery
 * time. Shows only when the request is one of the creator's customs.
 */
export function RequestCustomPay({
  requestId,
  creatorId,
  first,
  canEdit,
}: {
  requestId: string;
  creatorId: string;
  /** The team's first name for the creator */
  first: string;
  canEdit: boolean;
}) {
  const ids = useId();
  const tz = useViewerTimeZone();
  const [pay, setPay] = useState<CustomPay | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/requests/${requestId}/custom`);
      const d = await res.json().catch(() => null);
      setPay(d?.custom ?? null);
    } catch {
      setPay(null);
    }
  }, [requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!pay) return null;

  const save = async () => {
    const raw = (price ?? "").trim();
    const value = raw === "" ? null : Number(raw);
    if (value !== null && !(value > 0)) {
      toast.error("Enter what it sold for as a number");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/creators/${creatorId}/customs/${requestId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salePrice: value, currency: pay.currency }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error || "The price couldn't be saved");
      setPrice(null);
      toast.success(value === null ? "Price cleared" : `Price saved. ${first} sees what they'll earn on the request.`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The price couldn't be saved");
    } finally {
      setSaving(false);
    }
  };

  const shown = price ?? (pay.salePriceCents != null ? String(pay.salePriceCents / 100) : "");

  return (
    <section aria-labelledby={`${ids}-h`}>
      <h2 id={`${ids}-h`} className="mb-3 text-[17px] font-semibold text-ink">
        Custom pay
      </h2>
      <div className="space-y-3 rounded-[10px] bg-tile p-4 text-[14px]">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${ids}-price`} className="text-ink-2">
            Sold for
          </label>
          {canEdit && !pay.paid ? (
            <>
              <Input
                id={`${ids}-price`}
                inputMode="decimal"
                className="h-9 w-28"
                placeholder={pay.currency}
                value={shown}
                onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && price !== null) void save();
                }}
              />
              <span className="text-ink-2">{pay.currency}</span>
              {price !== null && (
                <Button size="sm" variant="outline" onClick={() => void save()} disabled={saving}>
                  {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
                  Save
                </Button>
              )}
            </>
          ) : (
            <span id={`${ids}-price`} className="font-semibold tabular-nums text-ink">
              {pay.salePriceCents != null ? cents(pay.salePriceCents, pay.currency) : "Not set"}
            </span>
          )}
        </div>

        {pay.deliveredAt ? (
          <p className="text-ink">
            In after {took(pay.sentAt, pay.deliveredAt)}: {fmtPercent(pay.steps[pay.current]?.percent ?? 0)}
            {pay.earnedCents != null && (
              <>
                , <span className="font-semibold tabular-nums">{cents(pay.earnedCents, pay.currency)}</span>
              </>
            )}
            {pay.paid ? " · paid" : pay.earnedCents != null ? " · to pay" : " · set the price to work out their pay"}
          </p>
        ) : (
          <ol className="space-y-1">
            {pay.steps.map((s, i) => (
              <li
                key={i}
                className={cn("flex items-baseline justify-between gap-3", i === pay.current ? "text-ink" : i < pay.current ? "text-ink-2 line-through" : "text-ink-2")}
              >
                <span>
                  {s.until ? `By ${formatStamp(s.until, tz)}` : "After that"}
                  {i === pay.current && <span className="ml-1.5 font-semibold no-underline">now</span>}
                </span>
                <span className="tabular-nums">
                  {fmtPercent(s.percent)}
                  {s.amountCents != null && <span className="font-semibold"> · {cents(s.amountCents, pay.currency)}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-[13px] text-ink-2">
          {pay.salePriceCents != null
            ? `${first} sees what they'll earn on this request.`
            : `Set the sale price and ${first} sees what they'll earn on this request.`}
        </p>
      </div>
    </section>
  );
}
