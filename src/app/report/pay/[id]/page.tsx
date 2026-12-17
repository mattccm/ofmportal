import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { creatorWhere, getPageAccess } from "@/lib/access/server";
import { NoAccess } from "@/components/access/no-access";
import { BRAND } from "@/lib/brand";
import { formatDueDay, formatDueLong } from "@/lib/due";
import { translator } from "@/lib/i18n";
import { loadPayReport, type ReportPeriod } from "@/lib/pay-report";
import { PayReportSheet } from "./pay-report-sheet";
import { ReportToolbar } from "./report-toolbar";

// Generic, like every creator page: the creator's name goes on the PDF only
export const metadata: Metadata = {
  title: { absolute: `Pay report · ${BRAND.productName}` },
  robots: { index: false, follow: false },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Payday Mon 15 Dec" / "December 2026", for the team's picker */
function periodLabel(p: ReportPeriod, now: Date): string {
  if (p.kind === "payday") return `Payday ${formatDueDay(p.payday, now)}`;
  const [y, m] = p.month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/**
 * A creator's pay report for one pay period, to save as a PDF and send them:
 * their salary for the payday, what late requests took off it week by week,
 * and every request that was due. Needs creatorInfo.contract (the same as
 * reading their contract and ticker). Outside the dashboard so it prints as a
 * plain sheet.
 */
export default async function PayReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ period?: string; lang?: string }>;
}) {
  const access = await getPageAccess();
  if (!access.has("creatorInfo.contract")) {
    return (
      <main className="min-h-dvh px-4 py-6">
        <NoAccess what="creators' contracts and pay" roleName={access.role.name} />
      </main>
    );
  }
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const inScope = await db.creator.findFirst({ where: { AND: [creatorWhere(access), { id }] }, select: { id: true } });
  if (!inScope) notFound();

  const now = new Date();
  const report = await loadPayReport(id, { periodKey: sp.period ?? null, lang: sp.lang ?? null, now });
  if (!report) notFound();

  const t = translator(report.lang);
  const p = report.period;
  const fileName = [
    report.name,
    t("Pay report"),
    p.kind === "payday" ? formatDueLong(p.payday, undefined, report.lang) : periodLabel(p, now),
  ].join(" – ");

  return (
    <main className="min-h-dvh bg-ground px-4 py-6 sm:px-8 sm:py-10 print:min-h-0 print:bg-white print:p-0">
      <ReportToolbar
        creatorId={report.creatorId}
        teamName={report.teamName}
        seeName={report.name}
        periods={report.periods.map((x) => ({ key: x.key, label: periodLabel(x, now) }))}
        period={p.key}
        lang={report.lang}
        creatorLang={report.creatorLang}
        fileName={fileName}
      />
      <PayReportSheet report={report} now={now} />
    </main>
  );
}
