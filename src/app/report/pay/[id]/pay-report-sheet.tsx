import { addDaysToKey, formatDueDay, formatDueLong, timeZoneCity, type DayKey } from "@/lib/due";
import { fmtPercent, lateWords, money, stepLabel } from "@/lib/accountability";
import { intlLocale, translator, type T } from "@/lib/i18n";
import type { PayReport, ReportTask, ReportWeek } from "@/lib/pay-report";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The report as the creator reads it: a sheet of paper in their language,
 * with the name they see. Nothing the team keeps to itself (their own name
 * for the creator, waiver notes, who waived) is on it.
 */
export function PayReportSheet({ report, now }: { report: PayReport; now: Date }) {
  const t = translator(report.lang);
  const day = (d: DayKey) => formatDueDay(d, now, report.lang);
  const range = (from: DayKey, to: DayKey) => `${day(from)} – ${day(to)}`;
  const { pay, period } = report;
  const counted = report.tasks.filter((x) => x.outcome === "late" || x.outcome === "lateOpen").length;
  const onTime = report.tasks.filter((x) => x.outcome === "onTime").length;
  const notIn = report.tasks.filter((x) => x.outcome === "open" || x.outcome === "lateOpen").length;

  return (
    <article
      lang={report.lang}
      aria-labelledby="report-h"
      className="report-sheet mx-auto w-full max-w-[820px] bg-white px-6 py-8 font-sans text-[14px] leading-normal text-[#16181d] sm:px-12 sm:py-12 print:max-w-none print:p-0"
    >
      <div className="flex items-baseline justify-between gap-6 border-b border-[#16181d] pb-5">
        <div>
          <p className="text-[13px] font-semibold tracking-[0.04em] text-[#5b606b]">{BRAND.name}</p>
          <h1 id="report-h" className="mt-1 text-[28px] font-extrabold leading-tight tracking-[-0.02em]">
            {t("Pay report")}
          </h1>
          <p className="mt-0.5 text-[17px] font-semibold">{report.name}</p>
        </div>
        <div className="text-right text-[13px] text-[#5b606b]">
          {period.kind === "payday" ? (
            <>
              <p className="text-[15px] font-semibold text-[#16181d]">
                {t("Payday {day}", { day: formatDueLong(period.payday, undefined, report.lang) })}
              </p>
              {report.from && report.to && <p>{t("For {from} to {to}", { from: day(report.from), to: day(report.to) })}</p>}
            </>
          ) : (
            <p className="text-[15px] font-semibold text-[#16181d]">{monthName(period.month, report.lang)}</p>
          )}
        </div>
      </div>

      {report.open && (
        <p className="mt-4 rounded-[6px] bg-[#f3f4f6] px-3 py-2 text-[13px] text-[#3d424b]">
          {t("This period isn't over yet. These are the figures as of {day}.", { day: day(report.today) })}
        </p>
      )}

      {pay && (
        <section aria-labelledby="pay-h" className="mt-7">
          <h2 id="pay-h" className="text-[17px] font-semibold">
            {t("Your pay")}
          </h2>
          <dl className="mt-2 divide-y divide-[#e3e5e9] border-y border-[#e3e5e9]">
            <Line label={t("Salary for this payday")} sub={report.rateText} value={money(pay.amount, pay.currency)} />
            <Line
              label={t("Taken off for late requests")}
              value={pay.overdue > 0 ? `−${money(pay.overdue, pay.currency)}` : money(0, pay.currency)}
              late={pay.overdue > 0}
            />
            <Line label={report.open ? t("To be paid, so far") : t("To be paid")} value={money(pay.net, pay.currency)} total />
          </dl>
        </section>
      )}

      {report.rules && (
        <section aria-labelledby="late-h" className="mt-8">
          <h2 id="late-h" className="text-[17px] font-semibold">
            {t("Late requests, week by week")}
          </h2>
          {report.weeks.length === 0 ? (
            <p className="mt-2 text-[#5b606b]">{t("No week ends in this period.")}</p>
          ) : (
            <ol className="mt-2 divide-y divide-[#e3e5e9] border-y border-[#e3e5e9]">
              {report.weeks.map((w) => (
                <WeekBlock key={w.weekStart} week={w} t={t} lang={report.lang} range={range(w.weekStart, addDaysToKey(w.weekStart, 6))} day={day} capPercent={report.rules!.capPercent} />
              ))}
            </ol>
          )}
        </section>
      )}

      <section aria-labelledby="tasks-h" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="tasks-h" className="text-[17px] font-semibold">
            {t("Requests due in this period")}
          </h2>
          {report.tasks.length > 0 && (
            <p className="text-[13px] text-[#5b606b]">
              {t("{onTime} on time, {late} late, {open} not submitted yet", { onTime, late: counted, open: notIn })}
            </p>
          )}
        </div>
        {report.tasks.length === 0 ? (
          <p className="mt-2 text-[#5b606b]">{t("No requests were due in this period.")}</p>
        ) : (
          <table className="mt-2 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#16181d] text-[12px] text-[#5b606b]">
                <th scope="col" className="py-2 pr-3 font-semibold">{t("Request")}</th>
                <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">{t("Sent")}</th>
                <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">{t("Due")}</th>
                <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">{t("Submitted")}</th>
                <th scope="col" className="py-2 font-semibold">{t("Result")}</th>
              </tr>
            </thead>
            <tbody>
              {report.tasks.map((task) => (
                <tr key={task.id} className="break-inside-avoid border-b border-[#e3e5e9] align-top">
                  <td className="py-2 pr-3 font-medium [overflow-wrap:anywhere]">{task.title}</td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums text-[#5b606b]">{day(task.sentOn)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{day(task.dueOn)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{task.deliveredOn ? day(task.deliveredOn) : "–"}</td>
                  <td className="py-2">
                    <Outcome task={task} t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {report.rules && (
        <section aria-labelledby="how-h" className="mt-8 break-inside-avoid border-t border-[#e3e5e9] pt-4 text-[12.5px] text-[#5b606b]">
          <h2 id="how-h" className="font-semibold text-[#16181d]">
            {t("How late requests are counted")}
          </h2>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {report.rules.steps.map((s, i) => {
              const step = stepLabel(i, report.rules!, report.lang);
              const percent = fmtPercent(s.percent);
              return (
                <li key={i}>
                  {s.maxTasks > 0
                    ? t("{step}: −{percent} a request, up to {n} a week", { step, percent, n: s.maxTasks })
                    : t("{step}: −{percent} a request", { step, percent })}
                </li>
              );
            })}
            <li>{t("Never more than −{percent} in one week.", { percent: fmtPercent(report.rules.capPercent) })}</li>
            {report.rules.minNoticeDays > 0 && (
              <li>{t("Only requests sent at least {n} days before they're due count.", { n: report.rules.minNoticeDays })}</li>
            )}
            <li>{t("A request is late once its due day ends in your time zone, until you submit it.")}</li>
            {pay && <li>{t("A week's percent is taken from a week's pay, on the first payday after the week ends.")}</li>}
          </ul>
        </section>
      )}

      <p className="mt-8 text-[12px] text-[#5b606b]">
        {t("Made on {day}. Days are in your time zone ({zone}).", {
          day: formatDueLong(report.today, undefined, report.lang),
          zone: timeZoneCity(report.timeZone),
        })}
      </p>
    </article>
  );
}

function Line({ label, sub, value, late, total }: { label: string; sub?: string | null; value: string; late?: boolean; total?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5">
      <dt>
        <span className={cn(total ? "text-[16px] font-semibold" : "font-medium")}>{label}</span>
        {sub && <span className="block text-[13px] text-[#5b606b]">{sub}</span>}
      </dt>
      <dd
        className={cn(
          "shrink-0 tabular-nums",
          total ? "text-[22px] font-extrabold tracking-[-0.01em]" : "text-[16px] font-semibold",
          late && "text-[#b42318]"
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function WeekBlock({
  week,
  t,
  lang,
  range,
  day,
  capPercent,
}: {
  week: ReportWeek;
  t: T;
  lang: PayReport["lang"];
  range: string;
  day: (d: DayKey) => string;
  capPercent: number;
}) {
  return (
    <li className="break-inside-avoid py-3">
      <div className="flex items-baseline justify-between gap-6">
        <span className="font-semibold">{t("Week of {range}", { range })}</span>
        <span className={cn("shrink-0 font-semibold tabular-nums", week.percent > 0 ? "text-[#b42318]" : "text-[#5b606b]")}>
          {week.percent > 0
            ? `−${fmtPercent(week.percent)}${week.amount != null && week.currency ? ` · −${money(week.amount, week.currency)}` : ""}`
            : t("Nothing late")}
        </span>
      </div>
      {week.capped && (
        <p className="mt-0.5 text-[13px] text-[#5b606b]">{t("Held at the {percent} weekly limit.", { percent: fmtPercent(capPercent) })}</p>
      )}
      {week.strikes.length > 0 && (
        <ul className="mt-1.5 space-y-1.5">
          {week.strikes.map((s) => (
            <li key={s.id} className="flex items-baseline justify-between gap-6 pl-4 text-[13.5px]">
              <span className="min-w-0">
                <span className="font-medium [overflow-wrap:anywhere]">{s.title}</span>
                <span className="block text-[12.5px] text-[#5b606b]">
                  {t("Was due {day}", { day: day(s.dueOn) })} · {lateWords(s.weeksLate, lang)}
                </span>
              </span>
              <span className={cn("shrink-0 tabular-nums", s.counted ? "font-semibold text-[#b42318]" : "text-[#5b606b]")}>
                {s.waived ? t("Waived") : s.overLimit ? t("Over the weekly limit") : `−${fmtPercent(s.percent)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Outcome({ task, t }: { task: ReportTask; t: T }) {
  const n = task.daysLate;
  const text =
    task.outcome === "onTime"
      ? t("On time")
      : task.outcome === "late"
        ? n === 1
          ? t("1 day late")
          : t("{n} days late", { n })
        : task.outcome === "open"
          ? t("Not submitted yet")
          : n === 1
            ? t("Not submitted, 1 day late so far")
            : t("Not submitted, {n} days late so far", { n });
  const late = task.outcome === "late" || task.outcome === "lateOpen";
  return (
    <>
      <span className={cn(late ? "font-semibold text-[#b42318]" : "text-[#16181d]")}>{text}</span>
      {late && !task.counts && <span className="block text-[12.5px] text-[#5b606b]">{t("Short notice, so it doesn't count")}</span>}
    </>
  );
}

function monthName(month: string, lang: PayReport["lang"]): string {
  const [y, m] = month.split("-").map(Number);
  const s = new Intl.DateTimeFormat(intlLocale(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1))
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}
