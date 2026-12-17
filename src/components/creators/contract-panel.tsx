"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileText, Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DayField } from "@/components/ui/day-field";
import { EmptyLine, Panel, Pill, SectionHead } from "@/components/creators/people-ui";
import { formatDueOn } from "@/components/title-wall";
import { cn } from "@/lib/utils";
import { addDaysToKey } from "@/lib/due";
import {
  CURRENCIES,
  DEFAULT_CUSTOMS,
  PAY_TYPE_LABEL,
  WEEKDAY_NAMES,
  defaultAccountability,
  fmtPercent,
  lateWords,
  money,
  nextPayday,
  nextRaise,
  overdueForPayday,
  payOn,
  paydayForWeek,
  rateOn,
  rateWords,
  stepLabel,
  weekMoney,
  type Accountability,
  type CreatorContract,
  type PayType,
  type Rate,
  type RatePer,
  type WeekFigure,
} from "@/lib/accountability";
import type { StrikeRow, Ticker } from "@/lib/accountability-server";
import { CommissionView } from "@/components/creators/commission-panel";
import { CustomsView, type CustomsData } from "@/components/creators/customs-panel";

const WEEKDAYS = WEEKDAY_NAMES;

interface Loaded {
  contract: CreatorContract | null;
  ticker: Ticker | null;
  today: string;
  /** The agency's templates, to pick the payslip task from (only for who can set contracts) */
  templates: { id: string; name: string }[];
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1 – 7 Dec" for a week starting on `start` */
function weekRange(start: string): string {
  const end = addDaysToKey(start, 6);
  const a = formatDueOn(start);
  const b = formatDueOn(end);
  return `${a} – ${b}`;
}

function rateLine(c: CreatorContract, today: string): string {
  const parts: string[] = [PAY_TYPE_LABEL[c.type]];
  const p = payOn(c.rates, today);
  if (p) parts.push(`${money(p.amount, p.currency)} a ${p.per}`);
  if (c.commission) parts.push(`${fmtPercent(c.commission.percent)} to the agency`);
  return parts.join(" · ");
}

/** "−$18.46", or null when there's no rate to price it */
function weekAmount(rates: Rate[], weekStart: string, percent: number): string | null {
  const m = weekMoney(rates, weekStart, percent);
  return m ? money(m.amount, m.currency) : null;
}

export function rulesSentence(r: Accountability): string {
  const steps = r.steps.map((s, i) => {
    const limit = s.maxTasks > 0 ? ` (up to ${s.maxTasks} a week)` : "";
    return `${stepLabel(i, r).toLowerCase()} −${fmtPercent(s.percent)} a request${limit}`;
  });
  return `${steps.join("; ")}. Never more than ${fmtPercent(r.capPercent)} a week${
    r.minNoticeDays > 0 ? `, and only for requests given at least ${plural(r.minNoticeDays, "day")}` : ""
  }.`;
}

/**
 * A creator's contract on their profile: pay terms and, for salaries with
 * overdue rules, this week's ticker. Hidden from roles without
 * creatorInfo.contract (the page doesn't render it); editing needs
 * creators.contract.
 */
export function CreatorContractPanel({
  creatorId,
  first,
  invoiceName,
  canEdit,
}: {
  creatorId: string;
  /** The team's first name for them */
  first: string;
  /** The name an invoice goes to (the name they see) */
  invoiceName: string;
  canEdit: boolean;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [customs, setCustoms] = useState<CustomsData | null>(null);

  const loadCustoms = useCallback(async () => {
    try {
      const res = await fetch(`/api/creators/${creatorId}/customs`);
      if (!res.ok) throw new Error();
      setCustoms(await res.json());
    } catch {
      setCustoms({ customs: [], totals: { owed: {}, paid: {}, unpriced: 0 } });
    }
  }, [creatorId]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/creators/${creatorId}/contract`);
      if (!res.ok) throw new Error();
      const d: Loaded = await res.json();
      setData(d);
      setFailed(false);
      if (d.contract?.customs) void loadCustoms();
    } catch {
      setFailed(true);
    }
  }, [creatorId, loadCustoms]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return (
      <section aria-labelledby="contract-h">
        <SectionHead id="contract-h" title="Contract" />
        <EmptyLine>
          The contract couldn&apos;t be loaded.{" "}
          <button type="button" className="font-medium text-ink underline underline-offset-[3px]" onClick={() => void load()}>
            Try again
          </button>
        </EmptyLine>
      </section>
    );
  }
  if (!data) {
    return (
      <section aria-labelledby="contract-h" aria-busy="true">
        <SectionHead id="contract-h" title="Contract" />
        <Panel className="h-24 animate-pulse">{null}</Panel>
      </section>
    );
  }

  const { contract, ticker } = data;
  if (!contract && !canEdit) return null;
  // A pay report needs a salary to report on, or an overdue ticker
  const hasReport = !!contract && (contract.rates.length > 0 || !!ticker);

  return (
    <section aria-labelledby="contract-h">
      <SectionHead
        id="contract-h"
        title="Contract"
        sub={contract ? rateLine(contract, data.today) : undefined}
        end={
          canEdit || hasReport ? (
            <div className="flex flex-wrap gap-2">
              {hasReport && (
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link href={`/report/pay/${creatorId}`}>
                    <FileText className="h-4 w-4" aria-hidden />
                    Pay report
                  </Link>
                </Button>
              )}
              {canEdit && (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  {contract ? "Edit contract" : "Add a contract"}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />
      {!contract ? (
        <EmptyLine>
          No contract for {first} yet. Add their pay, and for a salary the overdue rules that take late requests off it.
        </EmptyLine>
      ) : (
        <div className="space-y-4">
          {contract.rates.length > 0 && (
            <PayView contract={contract} ticker={ticker} today={data.today} customsOwed={contract.customs ? customs?.totals.owed ?? null : null} />
          )}
          {contract.type === "commission" ? (
            contract.commission ? (
              <CommissionView
                creatorId={creatorId}
                commission={contract.commission}
                invoiceName={invoiceName}
                canEdit={canEdit}
                today={data.today}
              />
            ) : (
              <EmptyLine>Set the agency&apos;s share on the contract to record {first}&apos;s payouts.</EmptyLine>
            )
          ) : ticker ? (
            <TickerView ticker={ticker} creatorId={creatorId} canEdit={canEdit} onChange={load} />
          ) : (
            <EmptyLine>
              {contract.type === "salary"
                ? `No overdue ticker for ${first}. Edit the contract to take overdue requests off their salary.`
                : `Overdue tickers are for salaries. ${first} is on ${PAY_TYPE_LABEL[contract.type].toLowerCase()}.`}
            </EmptyLine>
          )}
          {contract.customs && (
            <div>
              <h3 className="mb-2 text-[15px] font-semibold text-ink">Custom requests</h3>
              <CustomsView
                creatorId={creatorId}
                terms={contract.customs}
                data={customs}
                canEdit={canEdit}
                onChange={() => void loadCustoms()}
              />
            </div>
          )}
          {!contract.visibleToCreator && (
            <p className="text-[13px] text-ink-2">{first} can&apos;t read this contract in their portal.</p>
          )}
        </div>
      )}

      {canEdit && editing && (
        <ContractDialog
          creatorId={creatorId}
          first={first}
          initial={contract}
          today={data.today}
          templates={data.templates ?? []}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            setData((d) => (d ? { ...d, contract: next.contract, ticker: next.ticker } : d));
            setEditing(false);
            if (next.contract?.customs) void loadCustoms();
          }}
        />
      )}
    </section>
  );
}

// ---------- pay ----------

function PayView({
  contract,
  ticker,
  today,
  customsOwed,
}: {
  contract: CreatorContract;
  ticker: Ticker | null;
  today: string;
  /** Customs delivered and not paid yet, per currency (cents): added to the next payday */
  customsOwed: Record<string, number> | null;
}) {
  const { rates } = contract;
  const current = rateOn(rates, today);
  const now = payOn(rates, today);
  const upcoming = rates.find((r) => r.from > today) ?? null;
  const raise = nextRaise(rates, today);
  const payday = nextPayday(rates, today);
  const weeks = ticker ? [ticker.thisWeek, ...ticker.earlier].map((w) => ({ weekStart: w.weekStart, percent: w.percent })) : [];
  const off = payday && ticker ? overdueForPayday(rates, payday.day, weeks) : null;
  const earlier = rates.filter((r) => r !== current && r.from <= today).reverse();

  return (
    <Panel>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <dt className="text-[13px] text-ink-2">Pay now</dt>
          <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">
            {now ? `${money(now.amount, now.currency)} a ${now.per}` : "Not started"}
          </dd>
          {current && <dd className="text-[13px] text-ink-2">since {formatDueOn(current.from)}</dd>}
          {!current && upcoming && <dd className="text-[13px] text-ink-2">starts {formatDueOn(upcoming.from)}</dd>}
        </div>
        <div>
          <dt className="text-[13px] text-ink-2">Next raise</dt>
          {raise ? (
            <>
              <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">
                {money(raise.amount, raise.currency)} a {raise.per}
              </dd>
              <dd className="text-[13px] text-ink-2">on {formatDueOn(raise.on)}</dd>
            </>
          ) : upcoming && current ? (
            <>
              <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">
                {money(upcoming.amount, upcoming.currency)} a {upcoming.per}
              </dd>
              <dd className="text-[13px] text-ink-2">from {formatDueOn(upcoming.from)}</dd>
            </>
          ) : (
            <dd className="mt-0.5 text-[15px] text-ink-2">
              {current?.raise ? "At the ceiling" : "None set"}
            </dd>
          )}
        </div>
        <div className="sm:col-span-2">
          <dt className="text-[13px] text-ink-2">Next payday</dt>
          {payday ? (
            <>
              <dd className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">
                {formatDueOn(payday.day)} · {money(payday.amount, payday.currency)}
              </dd>
              {(() => {
                const minus = off?.amount ?? 0;
                // Customs in the payday's currency add to it; others are listed on their own
                const plus = (customsOwed?.[payday.currency] ?? 0) / 100;
                const otherCustoms = Object.entries(customsOwed ?? {}).filter(([c, v]) => c !== payday.currency && v > 0);
                if (minus <= 0 && plus <= 0 && !otherCustoms.length) return null;
                return (
                  <dd className="text-[13px] text-ink-2">
                    {minus > 0 && (
                      <>
                        <span className="font-semibold text-late">−{money(minus, off?.currency ?? payday.currency)}</span> overdue
                        so far
                      </>
                    )}
                    {minus > 0 && plus > 0 && ", "}
                    {plus > 0 && <span className="font-semibold text-ink">+{money(plus, payday.currency)}</span>}
                    {plus > 0 && " for customs"}
                    {(minus > 0 || plus > 0) && `, so ${money(Math.max(0, payday.amount - minus + plus), payday.currency)}`}
                    {otherCustoms.map(([c, v]) => ` · +${money(v / 100, c)} customs`).join("")}
                  </dd>
                );
              })()}
            </>
          ) : (
            <dd className="mt-0.5 text-[15px] text-ink-2">No paydays set</dd>
          )}
        </div>
      </dl>
      {current && <p className="mt-4 text-[13px] text-ink-2">{rateWords(current)}.</p>}
      {(earlier.length > 0 || upcoming) && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[13px] text-ink-2">
          {upcoming && current && (
            <li>
              From {formatDueOn(upcoming.from)}: {rateWords(upcoming)}
            </li>
          )}
          {earlier.map((r) => (
            <li key={r.from}>
              Earlier rate from {formatDueOn(r.from)}: {rateWords(r)}
            </li>
          ))}
        </ul>
      )}
      {ticker && (
        <p className="mt-3 text-[13px] text-ink-2">
          A week&apos;s overdue figure is a percent of a week&apos;s pay
          {now?.per === "month" ? " (a month's pay × 12 ÷ 52)" : ""}, taken off the first payday after the week ends.
        </p>
      )}
    </Panel>
  );
}

// ---------- the ticker ----------

function TickerView({
  ticker,
  creatorId,
  canEdit,
  onChange,
}: {
  ticker: Ticker;
  creatorId: string;
  canEdit: boolean;
  onChange: () => void;
}) {
  const { thisWeek, rules, contract } = ticker;
  const amount = weekAmount(contract.rates, thisWeek.weekStart, thisWeek.percent);
  const payday = amount ? paydayForWeek(contract.rates, thisWeek.weekStart) : null;
  const counted = thisWeek.strikes.filter((s) => s.counted).length;
  const [showEarlier, setShowEarlier] = useState(false);

  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-[13px] text-ink-2">This week, {weekRange(thisWeek.weekStart)}</p>
          <p className="mt-1 flex items-baseline gap-3">
            <span
              className={cn(
                "text-[32px] font-extrabold leading-none tracking-[-0.02em] tabular-nums",
                thisWeek.percent > 0 ? "text-late" : "text-ink"
              )}
            >
              {thisWeek.percent > 0 ? `−${fmtPercent(thisWeek.percent)}` : "0%"}
            </span>
            {amount && <span className="text-[17px] font-semibold tabular-nums text-ink">−{amount}</span>}
          </p>
          {payday && <p className="mt-1 text-[13px] text-ink-2">off the {formatDueOn(payday)} pay</p>}
        </div>
        <p className="text-sm text-ink-2">
          {counted ? `${plural(counted, "late request")} counted` : "Nothing late this week"}
          {thisWeek.capped ? `, held at the ${fmtPercent(rules.capPercent)} limit` : ""}
        </p>
      </div>

      {thisWeek.strikes.length > 0 && (
        <StrikeList week={thisWeek} creatorId={creatorId} canEdit={canEdit} onChange={onChange} />
      )}

      {ticker.openLate.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-ink">Late now</h3>
          <ul className="divide-y divide-line border-y border-line">
            {ticker.openLate.map((r) => (
              <li key={r.requestId} className="py-2.5">
                <Link href={`/dashboard/requests/${r.requestId}`} className="font-medium text-ink hover:underline">
                  {r.title}
                </Link>
                <span className="block text-[13px] text-ink-2">
                  due {formatDueOn(r.dueOn)} · {lateWords(r.weeksLate)}
                  {r.nextOn && r.nextPercent != null
                    ? ` · −${fmtPercent(r.nextPercent)} more on ${formatDueOn(r.nextOn)} if it's still late`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ticker.dueSoon.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-ink">Due in the next week</h3>
          <ul className="divide-y divide-line border-y border-line">
            {ticker.dueSoon.map((r) => (
              <li key={r.requestId} className="py-2.5">
                <Link href={`/dashboard/requests/${r.requestId}`} className="font-medium text-ink hover:underline">
                  {r.title}
                </Link>
                <span className="block text-[13px] text-ink-2">
                  due {formatDueOn(r.dueOn)} · −{fmtPercent(r.percent)} if it&apos;s late
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ticker.earlier.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showEarlier}
            onClick={() => setShowEarlier((s) => !s)}
            className="text-sm font-medium text-ink underline decoration-ctl-hi underline-offset-[3px] hover:decoration-ink"
          >
            {showEarlier ? "Hide earlier weeks" : `Earlier weeks (${ticker.earlier.length})`}
          </button>
          {showEarlier && (
            <ul className="mt-3 space-y-4">
              {ticker.earlier.map((w) => {
                const a = weekAmount(contract.rates, w.weekStart, w.percent);
                return (
                  <li key={w.weekStart}>
                    <p className="flex items-baseline justify-between gap-4 text-sm">
                      <span className="font-semibold text-ink">{weekRange(w.weekStart)}</span>
                      <span className={cn("font-semibold tabular-nums", w.percent > 0 ? "text-late" : "text-ink-2")}>
                        {w.percent > 0 ? `−${fmtPercent(w.percent)}` : "0%"}
                        {a ? ` · −${a}` : ""}
                      </span>
                    </p>
                    <StrikeList week={w} creatorId={creatorId} canEdit={canEdit} onChange={onChange} compact />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <p className="text-[13px] leading-relaxed text-ink-2">
        {rulesSentence(rules)} Counting since {formatDueOn(rules.startsOn)}.{" "}
        {rules.showCreator ? "They see this ticker in their portal." : "Only the team sees this."}
      </p>
    </Panel>
  );
}

function StrikeList({
  week,
  creatorId,
  canEdit,
  onChange,
  compact,
}: {
  week: WeekFigure<StrikeRow>;
  creatorId: string;
  canEdit: boolean;
  onChange: () => void;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  const setWaived = async (s: StrikeRow, waived: boolean) => {
    setBusy(s.id);
    try {
      const res = await fetch(`/api/creators/${creatorId}/strikes/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waived }),
      });
      if (!res.ok) throw new Error();
      toast.success(waived ? `${s.requestTitle} no longer counts that week` : `${s.requestTitle} counts again`);
      onChange();
    } catch {
      toast.error("That couldn't be saved. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <ul className={cn("divide-y divide-line border-y border-line", compact && "mt-2")}>
      {week.strikes.map(({ strike: s, counted, overLimit }) => (
        <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
          <div className="min-w-0 flex-1 basis-[220px]">
            {s.requestId ? (
              <Link href={`/dashboard/requests/${s.requestId}`} className="font-medium text-ink hover:underline">
                {s.requestTitle}
              </Link>
            ) : (
              <span className="font-medium text-ink">{s.requestTitle}</span>
            )}
            <p className="text-[13px] text-ink-2">
              due {formatDueOn(s.dueOn)} · {lateWords(s.weeksLate)} on {formatDueOn(s.day)}
              {s.waived && s.waivedByName ? ` · waived by ${s.waivedByName}` : ""}
            </p>
          </div>
          {s.waived ? (
            <Pill tone="quiet">Waived</Pill>
          ) : overLimit ? (
            <Pill tone="quiet">Over the weekly limit</Pill>
          ) : (
            <span className={cn("text-sm font-semibold tabular-nums", counted ? "text-late" : "text-ink-2")}>
              −{fmtPercent(s.percent)}
            </span>
          )}
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy === s.id}
              onClick={() => void setWaived(s, !s.waived)}
              aria-label={`${s.waived ? "Count again" : "Waive"}: ${s.requestTitle}, ${lateWords(s.weeksLate)}`}
            >
              {busy === s.id && <Loader2 className="animate-spin" aria-hidden="true" />}
              {s.waived ? "Count again" : "Waive"}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

// ---------- editing ----------

/** What the contract dialog sends (the PUT body's contract) */
export type ContractBody = Record<string, unknown> | null;

export function ContractDialog({
  creatorId,
  first,
  initial,
  today,
  templates,
  onClose,
  onSaved,
  onDraft,
}: {
  /** Omitted with onDraft: the creator doesn't exist yet */
  creatorId?: string;
  first: string;
  initial: CreatorContract | null;
  today: string;
  templates: { id: string; name: string }[];
  onClose: () => void;
  onSaved?: (next: { contract: CreatorContract | null; ticker: Ticker | null }) => void;
  /** Hand the contract back instead of saving it (adding a creator saves it after they're made) */
  onDraft?: (contract: ContractBody) => void;
}) {
  const ids = useId();
  const [type, setType] = useState<PayType>(initial?.type ?? "salary");
  // The custom-request clause, as typed
  const guessedCustom = templates.find((t) => /custom/i.test(t.name))?.id ?? null;
  const [customsOn, setCustomsOn] = useState(!!initial?.customs);
  const [customTemplateId, setCustomTemplateId] = useState<string | null>(
    initial?.customs ? initial.customs.templateId : guessedCustom
  );
  const [customTiers, setCustomTiers] = useState(
    (initial?.customs?.tiers ?? DEFAULT_CUSTOMS.tiers).map((t) => ({ withinDays: String(t.withinDays), percent: String(t.percent) }))
  );
  const [laterPercent, setLaterPercent] = useState(String(initial?.customs?.laterPercent ?? DEFAULT_CUSTOMS.laterPercent));
  const [customsCurrency, setCustomsCurrency] = useState(initial?.customs?.currency ?? "USD");
  const [visibleToCreator, setVisibleToCreator] = useState(initial ? initial.visibleToCreator : true);
  // Commission: the share as typed, so it can be cleared while editing
  const guessedPayslip = templates.find((t) => /payslip/i.test(t.name))?.id ?? null;
  const [split, setSplit] = useState(initial?.commission ? String(initial.commission.percent) : "");
  const [splitCurrency, setSplitCurrency] = useState(initial?.commission?.currency ?? "USD");
  const [payslipTemplateId, setPayslipTemplateId] = useState<string | null>(
    initial?.commission ? initial.commission.payslipTemplateId : guessedPayslip
  );
  const [dueDays, setDueDays] = useState(String(initial?.commission?.dueDays ?? 7));
  const [drafts, setDrafts] = useState<RateDraft[]>(() =>
    initial?.rates.length ? initial.rates.map(toDraft) : [emptyDraft(today)]
  );
  const [rules, setRules] = useState<Accountability>(
    initial?.accountability ? { ...initial.accountability } : { ...defaultAccountability(today), enabled: !initial }
  );
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const setStep = (i: number, patch: Partial<Accountability["steps"][number]>) =>
    setRules((r) => ({ ...r, steps: r.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const n = (v: string) => (v.trim() === "" ? NaN : Number(v));

  const save = async (remove = false) => {
    let body: { contract: unknown };
    if (remove) {
      body = { contract: null };
    } else {
      const rates: Rate[] = [];
      for (const d of drafts) {
        // A single empty rate means "no pay set"
        if (!d.amount.trim() && drafts.length === 1) break;
        const r = fromDraft(d);
        if (typeof r === "string") {
          toast.error(r);
          return;
        }
        rates.push(r);
      }
      if (type === "salary" && rules.enabled && rules.steps.some((s) => !Number.isFinite(s.percent) || !Number.isFinite(s.maxTasks))) {
        toast.error("Fill in every step's percent and limit");
        return;
      }
      let commission = null;
      if (type === "commission") {
        const pct = Number(split);
        const days = Number(dueDays || "0");
        if (!(pct > 0 && pct <= 100)) {
          toast.error("Enter the agency's share as a percent, like 40");
          return;
        }
        if (!Number.isInteger(days) || days < 0 || days > 365) {
          toast.error("Payment terms are 0 to 365 days");
          return;
        }
        commission = { percent: pct, currency: splitCurrency, payslipTemplateId, dueDays: days };
      }
      let customs = null;
      if (type !== "commission" && customsOn) {
        const tiers = customTiers.map((t) => ({ withinDays: Number(t.withinDays), percent: Number(t.percent) }));
        const later = Number(laterPercent || "0");
        if (tiers.some((t) => !(t.withinDays > 0) || !(t.percent >= 0 && t.percent <= 100)) || !(later >= 0 && later <= 100)) {
          toast.error("Fill in every delivery time in days and its share as a percent");
          return;
        }
        if (new Set(tiers.map((t) => t.withinDays)).size !== tiers.length) {
          toast.error("Each delivery time needs a different number of days");
          return;
        }
        customs = { templateId: customTemplateId, tiers, laterPercent: later, currency: customsCurrency };
      }
      body = {
        contract: {
          type,
          // Commission creators are paid by the platform, not a rate
          rates: type === "commission" ? [] : rates,
          accountability: type === "salary" ? rules : null,
          commission,
          customs,
          visibleToCreator,
        },
      };
    }
    if (onDraft) {
      onDraft(body.contract as ContractBody);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/creators/${creatorId}/contract`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error || "The contract couldn't be saved");
      toast.success(remove ? `${first}'s contract removed` : `${first}'s contract saved`);
      onSaved?.({ contract: d.contract ?? null, ticker: d.ticker ?? null });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The contract couldn't be saved");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? `${first}'s contract` : `Add a contract for ${first}`}</DialogTitle>
          <DialogDescription>Teammates who can see contracts see this{visibleToCreator ? `, and so does ${first}` : ""}.</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="space-y-2 sm:max-w-[220px]">
            <Label htmlFor={`${ids}-type`}>Pay</Label>
            <Select value={type} onValueChange={(v) => setType(v as PayType)}>
              <SelectTrigger id={`${ids}-type`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PAY_TYPE_LABEL) as PayType[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {PAY_TYPE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {type === "commission" ? (
            <fieldset className="space-y-4 rounded-[10px] border border-line p-4">
              <legend className="px-1 text-[15px] font-semibold text-ink">Commission</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={`${ids}-split`}>Agency&apos;s share of each payout</Label>
                  <div className="flex items-center gap-1.5 text-sm text-ink-2">
                    <Input
                      id={`${ids}-split`}
                      inputMode="decimal"
                      className="w-24"
                      placeholder="40"
                      value={split}
                      onChange={(e) => setSplit(e.target.value.replace(/[^\d.]/g, ""))}
                    />
                    %
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${ids}-split-cur`}>Payouts usually come in</Label>
                  <Select value={splitCurrency} onValueChange={setSplitCurrency}>
                    <SelectTrigger id={`${ids}-split-cur`} className="w-[120px]">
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
                <div className="space-y-2">
                  <Label htmlFor={`${ids}-payslip`}>Their payslip task</Label>
                  <Select
                    value={payslipTemplateId ?? "any"}
                    onValueChange={(v) => setPayslipTemplateId(v === "any" ? null : v)}
                  >
                    <SelectTrigger id={`${ids}-payslip`} aria-describedby={`${ids}-payslip-hint`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">Any request named &ldquo;payslip&rdquo;</SelectItem>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p id={`${ids}-payslip-hint`} className="text-[13px] text-ink-2">
                    Screenshots they upload there wait on their profile to be recorded.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${ids}-due`}>Invoices are due in</Label>
                  <div className="flex items-center gap-1.5 whitespace-nowrap text-sm text-ink-2">
                    <Input
                      id={`${ids}-due`}
                      inputMode="numeric"
                      className="w-20"
                      value={dueDays}
                      onChange={(e) => setDueDays(e.target.value.replace(/\D/g, ""))}
                    />
                    days
                  </div>
                </div>
              </div>
            </fieldset>
          ) : (
            <RateEditor drafts={drafts} setDrafts={setDrafts} today={today} />
          )}

          {type === "salary" && (
            <div className="space-y-4 rounded-[10px] border border-line p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Label id={`${ids}-on-l`} htmlFor={`${ids}-on`} className="text-[15px] font-semibold">
                    Overdue ticker
                  </Label>
                  <p id={`${ids}-on-d`} className="mt-1 text-[13px] text-ink-2">
                    Takes a percentage off their salary for each request still late at the end of its due day, and again every
                    week it stays late.
                  </p>
                </div>
                <Switch
                  id={`${ids}-on`}
                  aria-labelledby={`${ids}-on-l`}
                  aria-describedby={`${ids}-on-d`}
                  checked={rules.enabled}
                  onCheckedChange={(v) => setRules((r) => ({ ...r, enabled: v }))}
                />
              </div>

              {rules.enabled && (
                <>
                  <ol className="space-y-3">
                    {rules.steps.map((s, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <span className="w-full text-sm font-medium text-ink">{stepLabel(i, rules)}</span>
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-ink-2">
                          −
                          <Input
                            inputMode="decimal"
                            className="h-9 w-16"
                            aria-label={`${stepLabel(i, rules)}: percent a request`}
                            value={Number.isFinite(s.percent) ? String(s.percent) : ""}
                            onChange={(e) => setStep(i, { percent: n(e.target.value) })}
                          />
                          % a request
                        </span>
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-ink-2">
                          up to
                          <Input
                            inputMode="numeric"
                            className="h-9 w-14"
                            aria-label={`${stepLabel(i, rules)}: most requests a week, 0 for no limit`}
                            value={Number.isFinite(s.maxTasks) ? String(s.maxTasks) : ""}
                            onChange={(e) => setStep(i, { maxTasks: n(e.target.value) })}
                          />
                          a week
                        </span>
                      </li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={rules.steps.length >= 8}
                      onClick={() =>
                        setRules((r) => ({ ...r, steps: [...r.steps, { ...(r.steps[r.steps.length - 1] ?? { percent: 10, maxTasks: 7 }) }] }))
                      }
                    >
                      <Plus aria-hidden="true" />
                      Add a week
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={rules.steps.length <= 1}
                      onClick={() => setRules((r) => ({ ...r, steps: r.steps.slice(0, -1) }))}
                    >
                      <Minus aria-hidden="true" />
                      Remove the last
                    </Button>
                  </div>
                  <label className="flex items-start gap-2.5 text-sm text-ink">
                    <Checkbox
                      aria-labelledby={`${ids}-repeat`}
                      checked={rules.repeatLast}
                      onCheckedChange={(v) => setRules((r) => ({ ...r, repeatLast: v === true }))}
                      className="mt-0.5"
                    />
                    <span id={`${ids}-repeat`}>Keep taking the last step off every further week a request stays late</span>
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor={`${ids}-cap`}>Most off in one week</Label>
                      <div className="flex items-center gap-1.5 text-sm text-ink-2">
                        <Input
                          id={`${ids}-cap`}
                          inputMode="decimal"
                          className="h-9 w-20"
                          value={Number.isFinite(rules.capPercent) ? String(rules.capPercent) : ""}
                          onChange={(e) => setRules((r) => ({ ...r, capPercent: n(e.target.value) }))}
                        />
                        %
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${ids}-notice`}>Notice a request needs to count</Label>
                      <div className="flex items-center gap-1.5 whitespace-nowrap text-sm text-ink-2">
                        <Input
                          id={`${ids}-notice`}
                          inputMode="numeric"
                          className="h-9 w-20"
                          value={Number.isFinite(rules.minNoticeDays) ? String(rules.minNoticeDays) : ""}
                          onChange={(e) => setRules((r) => ({ ...r, minNoticeDays: n(e.target.value) }))}
                        />
                        days or more
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${ids}-week`}>Weeks start on</Label>
                      <Select value={String(rules.weekStartsOn)} onValueChange={(v) => setRules((r) => ({ ...r, weekStartsOn: Number(v) }))}>
                        <SelectTrigger id={`${ids}-week`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WEEKDAYS.map((d, i) => (
                            <SelectItem key={d} value={String(i)}>
                              {d}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <span className="block text-sm font-medium leading-none">Count from</span>
                      <DayField
                        label="Count late requests from"
                        value={rules.startsOn}
                        onChange={(v: string) => v && setRules((r) => ({ ...r, startsOn: v }))}
                        className="w-full"
                      />
                    </div>
                  </div>
                  <p className="text-[13px] text-ink-2">
                    Days and weeks follow {first}&apos;s time zone. A start day in the past counts each request as it stands
                    today. Changes apply from now on: weeks already counted keep their figures, and you can waive any of them.
                  </p>

                  <div className="flex items-start justify-between gap-4 border-t border-line pt-4">
                    <div>
                      <Label id={`${ids}-show-l`} htmlFor={`${ids}-show`} className="font-semibold">
                        Show {first} their ticker
                      </Label>
                      <p id={`${ids}-show-d`} className="mt-1 text-[13px] text-ink-2">
                        Their portal home shows this week&apos;s figure, what&apos;s late and what&apos;s due soon.
                      </p>
                    </div>
                    <Switch
                      id={`${ids}-show`}
                      aria-labelledby={`${ids}-show-l`}
                      aria-describedby={`${ids}-show-d`}
                      checked={rules.showCreator}
                      onCheckedChange={(v) => setRules((r) => ({ ...r, showCreator: v }))}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {type !== "commission" && (
            <div className="space-y-4 rounded-[10px] border border-line p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Label id={`${ids}-cu-l`} htmlFor={`${ids}-cu`} className="text-[15px] font-semibold">
                    Custom requests
                  </Label>
                  <p id={`${ids}-cu-d`} className="mt-1 text-[13px] text-ink-2">
                    They earn a share of what each custom sells for, more the faster they deliver it.
                  </p>
                </div>
                <Switch
                  id={`${ids}-cu`}
                  aria-labelledby={`${ids}-cu-l`}
                  aria-describedby={`${ids}-cu-d`}
                  checked={customsOn}
                  onCheckedChange={setCustomsOn}
                />
              </div>
              {customsOn && (
                <>
                  <ol className="space-y-2">
                    {customTiers.map((t, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                        <span className="whitespace-nowrap">Delivered within</span>
                        <Input
                          inputMode="decimal"
                          className="h-9 w-16"
                          aria-label={`Delivery time ${i + 1}, in days`}
                          value={t.withinDays}
                          onChange={(e) =>
                            setCustomTiers((ts) => ts.map((x, j) => (j === i ? { ...x, withinDays: e.target.value.replace(/[^\d.]/g, "") } : x)))
                          }
                        />
                        <span className="whitespace-nowrap">days:</span>
                        <Input
                          inputMode="decimal"
                          className="h-9 w-16"
                          aria-label={`Share for delivery time ${i + 1}, percent`}
                          value={t.percent}
                          onChange={(e) =>
                            setCustomTiers((ts) => ts.map((x, j) => (j === i ? { ...x, percent: e.target.value.replace(/[^\d.]/g, "") } : x)))
                          }
                        />
                        <span className="whitespace-nowrap">% of the sale</span>
                        {customTiers.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Remove delivery time ${i + 1}`}
                            onClick={() => setCustomTiers((ts) => ts.filter((_, j) => j !== i))}
                          >
                            Remove
                          </Button>
                        )}
                      </li>
                    ))}
                    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                      <span className="whitespace-nowrap">Later than that:</span>
                      <Input
                        inputMode="decimal"
                        className="h-9 w-16"
                        aria-label="Share when delivered later, percent"
                        value={laterPercent}
                        onChange={(e) => setLaterPercent(e.target.value.replace(/[^\d.]/g, ""))}
                      />
                      <span className="whitespace-nowrap">% of the sale</span>
                    </li>
                  </ol>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={customTiers.length >= 6}
                    onClick={() =>
                      setCustomTiers((ts) => [
                        ...ts,
                        { withinDays: String((Number(ts[ts.length - 1]?.withinDays) || 0) + 7), percent: laterPercent || "0" },
                      ])
                    }
                  >
                    <Plus aria-hidden="true" />
                    Add a delivery time
                  </Button>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor={`${ids}-cu-tpl`}>Their custom requests</Label>
                      <Select value={customTemplateId ?? "any"} onValueChange={(v) => setCustomTemplateId(v === "any" ? null : v)}>
                        <SelectTrigger id={`${ids}-cu-tpl`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="any">Any request named &ldquo;custom&rdquo;</SelectItem>
                          {templates.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${ids}-cu-cur`}>Sale prices are in</Label>
                      <Select value={customsCurrency} onValueChange={setCustomsCurrency}>
                        <SelectTrigger id={`${ids}-cu-cur`} className="w-[120px]">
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
                  <p className="text-[13px] text-ink-2">
                    Delivery time runs from when the request is sent to when they submit it. On a $250 custom, 30% / 25% / 20%
                    pays $75, $62.50 or $50.
                  </p>
                </>
              )}
            </div>
          )}

          <div className="flex items-start justify-between gap-4 rounded-[10px] border border-line p-4">
            <div>
              <Label id={`${ids}-vis-l`} htmlFor={`${ids}-vis`} className="text-[15px] font-semibold">
                {first} can read this contract
              </Label>
              <p id={`${ids}-vis-d`} className="mt-1 text-[13px] text-ink-2">
                In their portal, under Settings: their pay, raises, paydays and every clause, with what each has come to.
              </p>
            </div>
            <Switch
              id={`${ids}-vis`}
              aria-labelledby={`${ids}-vis-l`}
              aria-describedby={`${ids}-vis-d`}
              checked={visibleToCreator}
              onCheckedChange={setVisibleToCreator}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {initial && !onDraft ? (
            confirmRemove ? (
              <Button variant="outline" className="text-late" disabled={saving} onClick={() => void save(true)}>
                Remove it, ticker included
              </Button>
            ) : (
              <Button variant="ghost" disabled={saving} onClick={() => setConfirmRemove(true)}>
                Remove contract
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {onDraft ? "Use this contract" : "Save contract"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- rates in the dialog ----------

interface RateDraft {
  key: string;
  from: string;
  amount: string;
  currency: string;
  per: RatePer;
  /** Monthly paydays as typed: "1, 15" */
  monthDays: string;
  /** Weekly payday: "0".."6", or "" for none */
  weekday: string;
  raiseOn: boolean;
  raiseAmount: string;
  raiseEvery: string;
  raiseUnit: RatePer;
  raiseUpTo: string;
}

let draftKeys = 0;
const nextKey = () => `r${++draftKeys}`;

function emptyDraft(today: string): RateDraft {
  return {
    key: nextKey(),
    from: today,
    amount: "",
    currency: "USD",
    per: "month",
    monthDays: "1, 15",
    weekday: "",
    raiseOn: false,
    raiseAmount: "",
    raiseEvery: "1",
    raiseUnit: "month",
    raiseUpTo: "",
  };
}

function toDraft(r: Rate): RateDraft {
  return {
    key: nextKey(),
    from: r.from,
    amount: String(r.amount),
    currency: r.currency,
    per: r.per,
    monthDays: r.per === "month" ? r.payDays.map((d) => (d >= 31 ? "last" : String(d))).join(", ") : "1, 15",
    weekday: r.per === "week" && r.payDays.length ? String(r.payDays[0]) : "",
    raiseOn: !!r.raise,
    raiseAmount: r.raise ? String(r.raise.amount) : "",
    raiseEvery: r.raise ? String(r.raise.every) : "1",
    raiseUnit: r.raise?.unit ?? r.per,
    raiseUpTo: r.raise?.upTo != null ? String(r.raise.upTo) : "",
  };
}

/** A draft as a rate, or what's wrong with it */
function fromDraft(d: RateDraft): Rate | string {
  const amount = Number(d.amount);
  if (!(amount > 0)) return "Enter each rate's amount as a number";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.from)) return "Pick the day each rate starts";
  let payDays: number[] = [];
  if (d.per === "month") {
    const parts = d.monthDays.split(/[\s,]+/).filter(Boolean);
    for (const p of parts) {
      const n = /^last$/i.test(p) ? 31 : Number(p.replace(/(st|nd|rd|th)$/i, ""));
      if (!Number.isInteger(n) || n < 1 || n > 31) return "Paydays are days of the month, like 1, 15 (or last)";
      if (!payDays.includes(n)) payDays.push(n);
    }
    payDays = payDays.sort((a, b) => a - b);
  } else if (d.weekday !== "") {
    payDays = [Number(d.weekday)];
  }
  let raise: Rate["raise"] = null;
  if (d.raiseOn) {
    const ra = Number(d.raiseAmount);
    const every = Number(d.raiseEvery);
    const upTo = d.raiseUpTo.trim() ? Number(d.raiseUpTo) : null;
    if (!(ra > 0)) return "Enter how much the rate goes up by";
    if (!Number.isInteger(every) || every < 1 || every > 52) return "A raise comes every 1 to 52 weeks or months";
    if (upTo !== null && !(upTo > amount)) return "The most it goes up to must be above the starting amount";
    raise = { amount: ra, every, unit: d.raiseUnit, upTo };
  }
  return { from: d.from, amount, currency: d.currency, per: d.per, payDays, raise };
}

function RateEditor({
  drafts,
  setDrafts,
  today,
}: {
  drafts: RateDraft[];
  setDrafts: React.Dispatch<React.SetStateAction<RateDraft[]>>;
  today: string;
}) {
  const ids = useId();
  const current = drafts[drafts.length - 1];
  const earlier = drafts.slice(0, -1);
  const set = (patch: Partial<RateDraft>) =>
    setDrafts((ds) => ds.map((d, i) => (i === ds.length - 1 ? { ...d, ...patch } : d)));
  const n = (v: string) => v.replace(/[^\d.]/g, "");

  const addChange = () => {
    const last = drafts[drafts.length - 1];
    const from = last.from >= today ? addDaysToKey(last.from, 1) : today;
    setDrafts((ds) => [...ds, { ...last, key: nextKey(), from }]);
  };

  return (
    <fieldset className="space-y-4 rounded-[10px] border border-line p-4">
      <legend className="px-1 text-[15px] font-semibold text-ink">Rate</legend>

      {earlier.length > 0 && (
        <ul className="space-y-1.5 text-[13px] text-ink-2">
          {earlier.map((d, i) => {
            const r = fromDraft(d);
            return (
              <li key={d.key} className="flex items-baseline justify-between gap-3">
                <span>
                  From {formatDueOn(d.from)}: {typeof r === "string" ? r : rateWords(r)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove the rate from ${formatDueOn(d.from)}`}
                  onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="space-y-2">
        <Label htmlFor={`${ids}-amount`}>{earlier.length ? `From ${formatDueOn(current.from)}` : "Amount"}</Label>
        <div className="flex gap-2">
          <Input
            id={`${ids}-amount`}
            inputMode="decimal"
            placeholder={earlier.length ? "Amount" : "Optional"}
            value={current.amount}
            onChange={(e) => set({ amount: n(e.target.value) })}
            className="min-w-[96px] flex-1"
          />
          <Select value={current.currency} onValueChange={(v) => set({ currency: v })}>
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
          <Select value={current.per} onValueChange={(v) => set({ per: v as RatePer, raiseUnit: v as RatePer })}>
            <SelectTrigger className="w-[112px]" aria-label="Paid every">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">a week</SelectItem>
              <SelectItem value="month">a month</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <span className="block text-sm font-medium leading-none">{earlier.length ? "Starts on" : "Started on"}</span>
          <DayField
            label={earlier.length ? "New rate starts on" : "Pay started on"}
            value={current.from}
            onChange={(v: string) => v && set({ from: v })}
            min={earlier.length ? addDaysToKey(earlier[earlier.length - 1].from, 1) : undefined}
            className="w-full"
          />
        </div>
        {current.per === "month" ? (
          <div className="space-y-2">
            <Label htmlFor={`${ids}-days`}>Paid on</Label>
            <Input
              id={`${ids}-days`}
              value={current.monthDays}
              onChange={(e) => set({ monthDays: e.target.value })}
              placeholder="1, 15"
              aria-describedby={`${ids}-days-hint`}
            />
            <p id={`${ids}-days-hint`} className="text-[13px] text-ink-2">
              Days of the month, or &ldquo;last&rdquo;. Each payday pays an equal share.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor={`${ids}-weekday`}>Paid on</Label>
            <Select value={current.weekday || "none"} onValueChange={(v) => set({ weekday: v === "none" ? "" : v })}>
              <SelectTrigger id={`${ids}-weekday`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not set</SelectItem>
                {WEEKDAY_NAMES.map((d, i) => (
                  <SelectItem key={d} value={String(i)}>
                    {d}s
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <label className="flex items-start gap-2.5 text-sm text-ink">
        <Checkbox
          aria-labelledby={`${ids}-raise-l`}
          checked={current.raiseOn}
          onCheckedChange={(v) => set({ raiseOn: v === true })}
          className="mt-0.5"
        />
        <span id={`${ids}-raise-l`}>Goes up by itself</span>
      </label>
      {current.raiseOn && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-ink-2">
          +
          <Input
            inputMode="decimal"
            className="h-9 w-20"
            aria-label="Raise amount"
            value={current.raiseAmount}
            onChange={(e) => set({ raiseAmount: n(e.target.value) })}
          />
          every
          <Input
            inputMode="numeric"
            className="h-9 w-14"
            aria-label="Raise every"
            value={current.raiseEvery}
            onChange={(e) => set({ raiseEvery: e.target.value.replace(/\D/g, "") })}
          />
          <Select value={current.raiseUnit} onValueChange={(v) => set({ raiseUnit: v as RatePer })}>
            <SelectTrigger className="h-9 w-[104px]" aria-label="Raise unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">{current.raiseEvery === "1" ? "week" : "weeks"}</SelectItem>
              <SelectItem value="month">{current.raiseEvery === "1" ? "month" : "months"}</SelectItem>
            </SelectContent>
          </Select>
          <span className="whitespace-nowrap">up to</span>
          <Input
            inputMode="decimal"
            className="h-9 w-24"
            aria-label="Most it goes up to (optional)"
            placeholder="No limit"
            value={current.raiseUpTo}
            onChange={(e) => set({ raiseUpTo: n(e.target.value) })}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Button type="button" variant="outline" size="sm" disabled={!current.amount.trim()} onClick={addChange}>
          <Plus aria-hidden="true" />
          Change the rate from a date
        </Button>
        {earlier.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setDrafts((ds) => ds.slice(0, -1))}>
            Remove this change
          </Button>
        )}
      </div>
      <p className="-mt-2 text-[13px] text-ink-2">
        A new rate from a date keeps earlier weeks at the pay they had. Raises count from each rate&apos;s start day.
      </p>
    </fieldset>
  );
}
