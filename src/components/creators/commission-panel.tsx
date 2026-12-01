"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Eye, Loader2, MoreHorizontal, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DayField } from "@/components/ui/day-field";
import { EmptyLine, Panel, Pill } from "@/components/creators/people-ui";
import { formatDueOn } from "@/components/title-wall";
import { useAccess } from "@/lib/access/client";
import { addDaysToKey } from "@/lib/due";
import { CURRENCIES, commissionCents, fmtPercent, money, type Commission } from "@/lib/accountability";
import type { PayoutRow, PayoutTotals, PayslipUpload } from "@/lib/payouts-server";

interface Loaded {
  payouts: PayoutRow[];
  totals: PayoutTotals;
  payslips: PayslipUpload[];
}

const cents = (n: number, currency: string) => money(n / 100, currency);

/** "$624.68" or "$624.68 + £20.00" */
function sumWords(byCurrency: Record<string, number>): string {
  const parts = Object.entries(byCurrency)
    .filter(([, v]) => v > 0)
    .map(([c, v]) => cents(v, c));
  return parts.length ? parts.join(" + ") : "Nothing";
}

const STATUS_PILL = {
  open: { label: "To invoice", tone: "neutral" },
  invoiced: { label: "Invoiced", tone: "ready" },
  paid: { label: "Paid", tone: "quiet" },
} as const;

/**
 * A commission creator's payouts on their profile: what they were paid (read
 * off their payslip screenshots), the agency's share, and whether it has been
 * invoiced and paid.
 */
export function CommissionView({
  creatorId,
  commission,
  invoiceName,
  canEdit,
  today,
}: {
  creatorId: string;
  commission: Commission;
  /** The name an invoice goes to (the name they see) */
  invoiceName: string;
  canEdit: boolean;
  today: string;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [recording, setRecording] = useState<{ payslip?: PayslipUpload; payout?: PayoutRow } | null>(null);
  const [invoicing, setInvoicing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/creators/${creatorId}/payouts`);
      if (!res.ok) throw new Error();
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [creatorId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mark = async (ids: string[], status: PayoutRow["status"], invoiceNumber?: string) => {
    const res = await fetch(`/api/creators/${creatorId}/payouts`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, status, ...(invoiceNumber !== undefined ? { invoiceNumber } : {}) }),
    });
    if (!res.ok) throw new Error();
    await load();
  };

  const remove = async (p: PayoutRow) => {
    try {
      const res = await fetch(`/api/creators/${creatorId}/payouts/${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Payout deleted");
      await load();
    } catch {
      toast.error("The payout couldn't be deleted. Try again.");
    }
  };

  if (failed) {
    return (
      <EmptyLine>
        Payouts couldn&apos;t be loaded.{" "}
        <button type="button" className="font-medium text-ink underline underline-offset-[3px]" onClick={() => void load()}>
          Try again
        </button>
      </EmptyLine>
    );
  }
  if (!data) return <Panel className="h-24 animate-pulse">{null}</Panel>;

  const open = data.payouts.filter((p) => p.status === "open");

  return (
    <Panel className="space-y-5">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <dt className="text-[13px] text-ink-2">Agency&apos;s share</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{fmtPercent(commission.percent)}</dd>
          <dd className="text-[13px] text-ink-2">of each payout</dd>
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">To invoice</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{sumWords(data.totals.toInvoice)}</dd>
          <dd className="text-[13px] text-ink-2">{open.length ? `from ${open.length} payout${open.length === 1 ? "" : "s"}` : "all invoiced"}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">Invoiced, not paid</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{sumWords(data.totals.invoiced)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">Paid</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{sumWords(data.totals.paid)}</dd>
        </div>
      </dl>

      {data.payslips.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-ink">
            Payslips to record <span className="font-normal text-ink-2">({data.payslips.length})</span>
          </h3>
          <ul className="divide-y divide-line border-y border-line">
            {data.payslips.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <div className="min-w-0 flex-1 basis-[220px]">
                  <span className="font-medium text-ink">{u.fileName}</span>
                  <p className="text-[13px] text-ink-2">
                    <Link href={`/dashboard/requests/${u.requestId}`} className="hover:underline">
                      {u.requestTitle}
                    </Link>
                    {u.uploadedAt ? ` · uploaded ${formatDueOn(u.uploadedAt.slice(0, 10))}` : ""}
                  </p>
                </div>
                {canEdit && (
                  <Button size="sm" variant="outline" onClick={() => setRecording({ payslip: u })}>
                    Record
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.payouts.length === 0 ? (
        <p className="text-sm text-ink-2">
          No payouts yet. When they upload a payslip, record what they were paid and the agency&apos;s share is worked out
          for the invoice.
        </p>
      ) : (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-ink">Payouts</h3>
          <ul className="divide-y divide-line border-y border-line">
            {data.payouts.map((p) => {
              const pill = STATUS_PILL[p.status];
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <div className="min-w-0 flex-1 basis-[240px]">
                    <p className="font-medium tabular-nums text-ink">
                      {cents(p.amountCents, p.currency)} received {formatDueOn(p.receivedOn)}
                    </p>
                    <p className="text-[13px] text-ink-2">
                      {[
                        `${fmtPercent(p.percent)} = ${cents(p.commissionCents, p.currency)}`,
                        p.reference ? `ref ${p.reference}` : null,
                        p.invoiceNumber ? `invoice ${p.invoiceNumber}` : null,
                        p.requestId ? null : "entered by hand",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Pill tone={pill.tone}>{pill.label}</Pill>
                  {p.requestId && (
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/dashboard/requests/${p.requestId}`}>Payslip</Link>
                    </Button>
                  )}
                  {canEdit && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`More for the payout received ${formatDueOn(p.receivedOn)}`}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {p.status !== "paid" && (
                          <DropdownMenuItem
                            onClick={() =>
                              mark([p.id], "paid")
                                .then(() => toast.success("Marked paid"))
                                .catch(() => toast.error("That couldn't be saved. Try again."))
                            }
                          >
                            Mark paid
                          </DropdownMenuItem>
                        )}
                        {p.status !== "open" && (
                          <DropdownMenuItem
                            onClick={() =>
                              mark([p.id], "open")
                                .then(() => toast.success("Back to invoice"))
                                .catch(() => toast.error("That couldn't be saved. Try again."))
                            }
                          >
                            Back to &ldquo;to invoice&rdquo;
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => setRecording({ payout: p })}>Edit</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-late focus:text-late" onClick={() => void remove(p)}>
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRecording({})}>
            <Plus aria-hidden="true" />
            Record a payout
          </Button>
          {open.length > 0 && (
            <Button size="sm" onClick={() => setInvoicing(true)}>
              Invoice {open.length === 1 ? "the open payout" : `${open.length} open payouts`}
            </Button>
          )}
        </div>
      )}

      {recording && (
        <PayoutDialog
          creatorId={creatorId}
          commission={commission}
          today={today}
          payslip={recording.payslip}
          payout={recording.payout}
          onClose={() => setRecording(null)}
          onSaved={() => {
            setRecording(null);
            void load();
          }}
        />
      )}
      {invoicing && (
        <InvoiceDialog
          payouts={open}
          commission={commission}
          invoiceName={invoiceName}
          today={today}
          onClose={() => setInvoicing(false)}
          onInvoiced={async (number) => {
            await mark(
              open.map((p) => p.id),
              "invoiced",
              number
            );
            setInvoicing(false);
            toast.success(open.length === 1 ? "Marked invoiced" : `${open.length} payouts marked invoiced`);
          }}
        />
      )}
    </Panel>
  );
}

function PayoutDialog({
  creatorId,
  commission,
  today,
  payslip,
  payout,
  onClose,
  onSaved,
}: {
  creatorId: string;
  commission: Commission;
  today: string;
  payslip?: PayslipUpload;
  payout?: PayoutRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const ids = useId();
  const { can } = useAccess();
  const [receivedOn, setReceivedOn] = useState(payout?.receivedOn ?? payslip?.uploadedAt?.slice(0, 10) ?? today);
  const [amount, setAmount] = useState(payout ? String(payout.amountCents / 100) : "");
  const [currency, setCurrency] = useState(payout?.currency ?? commission.currency);
  const [reference, setReference] = useState(payout?.reference ?? "");
  const [note, setNote] = useState(payout?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [loadingShot, setLoadingShot] = useState(false);
  const uploadId = payslip?.id ?? payout?.uploadId ?? null;
  const percent = payout?.percent ?? commission.percent;
  const amountCents = Math.round(Number(amount) * 100);
  const share = Number(amount) > 0 ? cents(commissionCents(amountCents, percent), currency) : null;

  const showShot = async () => {
    if (!uploadId) return;
    setLoadingShot(true);
    try {
      const res = await fetch(`/api/uploads/${uploadId}/url`);
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.url) throw new Error();
      setShot(d.url);
    } catch {
      toast.error("The screenshot couldn't be shown. Open the payslip request instead.");
    } finally {
      setLoadingShot(false);
    }
  };

  const save = async () => {
    if (!(Number(amount) > 0)) {
      toast.error("Enter the amount they received");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(payout ? `/api/creators/${creatorId}/payouts/${payout.id}` : `/api/creators/${creatorId}/payouts`, {
        method: payout ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receivedOn,
          amount: Number(amount),
          currency,
          reference: reference.trim() || (payout ? null : undefined),
          note: note.trim() || (payout ? null : undefined),
          ...(payout ? {} : { uploadId }),
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error || "The payout couldn't be saved");
      toast.success(payout ? "Payout updated" : "Payout recorded");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The payout couldn't be saved");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{payout ? "Edit payout" : "Record a payout"}</DialogTitle>
          <DialogDescription>
            {payslip ? `From ${payslip.fileName} in ${payslip.requestTitle}. ` : ""}What landed in their account, as the
            payslip shows it.
          </DialogDescription>
        </DialogHeader>

        {uploadId && (
          <div>
            {shot ? (
              // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL, not an optimisable asset
              <img src={shot} alt="The payslip screenshot" className="max-h-[420px] w-full rounded-[8px] bg-well object-contain" />
            ) : can("review.reveal") ? (
              <Button type="button" variant="outline" size="sm" onClick={() => void showShot()} disabled={loadingShot}>
                {loadingShot ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Eye aria-hidden="true" />}
                Show the screenshot
              </Button>
            ) : (
              <p className="text-[13px] text-ink-2">Your role can&apos;t reveal uploads. Open the payslip request to read it.</p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${ids}-amount`}>Amount received</Label>
            <div className="flex gap-2">
              <Input
                id={`${ids}-amount`}
                inputMode="decimal"
                placeholder="1561.71"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                className="min-w-0 flex-1"
              />
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="w-[88px]" aria-label="Currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <span className="block text-sm font-medium leading-none">Received on</span>
            <DayField label="Received on" value={receivedOn} onChange={(v: string) => v && setReceivedOn(v)} className="w-full" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${ids}-ref`}>Reference (optional)</Label>
            <Input
              id={`${ids}-ref`}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="The bank or platform reference"
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${ids}-note`}>Note (optional)</Label>
            <Input id={`${ids}-note`} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>

        <p className="rounded-[8px] bg-tile-hi px-3 py-2.5 text-sm text-ink" aria-live="polite">
          Agency&apos;s share at {fmtPercent(percent)}:{" "}
          <span className="font-semibold tabular-nums">{share ?? "enter the amount"}</span>
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {payout ? "Save payout" : "Record payout"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The invoice's lines as text, to paste into the invoicing app */
export function invoiceText(
  invoiceName: string,
  payouts: PayoutRow[],
  commission: Commission,
  today: string,
  number: string
): string {
  const byCurrency: Record<string, number> = {};
  const lines = payouts
    .slice()
    .sort((a, b) => (a.receivedOn < b.receivedOn ? -1 : 1))
    .map((p) => {
      byCurrency[p.currency] = (byCurrency[p.currency] ?? 0) + p.commissionCents;
      return `Commission ${fmtPercent(p.percent)} of payout received ${formatDueOn(p.receivedOn)}${
        p.reference ? ` (ref ${p.reference})` : ""
      }: ${cents(p.amountCents, p.currency)} x ${fmtPercent(p.percent)} = ${cents(p.commissionCents, p.currency)}`;
    });
  const due = addDaysToKey(today, commission.dueDays);
  return [
    `Invoice${number ? ` ${number}` : ""} to ${invoiceName}`,
    `Date: ${formatDueOn(today)}${commission.dueDays ? ` · Due: ${formatDueOn(due)}` : ""}`,
    "",
    ...lines,
    "",
    `Total: ${sumWords(byCurrency)}`,
  ].join("\n");
}

function InvoiceDialog({
  payouts,
  commission,
  invoiceName,
  today,
  onClose,
  onInvoiced,
}: {
  payouts: PayoutRow[];
  commission: Commission;
  invoiceName: string;
  today: string;
  onClose: () => void;
  onInvoiced: (invoiceNumber: string) => Promise<void>;
}) {
  const ids = useId();
  const [number, setNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const text = invoiceText(invoiceName, payouts, commission, today, number.trim());

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Invoice details copied");
    } catch {
      toast.error("They couldn't be copied. Select the text instead.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invoice {invoiceName}</DialogTitle>
          <DialogDescription>
            Make the invoice in your invoicing app with these lines, then mark them invoiced here.
          </DialogDescription>
        </DialogHeader>
        <pre className="whitespace-pre-wrap rounded-[8px] bg-well p-3 font-sans text-[13px] leading-relaxed text-ink">{text}</pre>
        <div className="space-y-2">
          <Label htmlFor={`${ids}-num`}>Invoice number (optional)</Label>
          <Input id={`${ids}-num`} value={number} onChange={(e) => setNumber(e.target.value)} placeholder="INV-0042" />
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" onClick={() => void copy()}>
            <Copy aria-hidden="true" />
            Copy the details
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onInvoiced(number.trim());
                } catch {
                  toast.error("That couldn't be saved. Try again.");
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              Mark invoiced
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
