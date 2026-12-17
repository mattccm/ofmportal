"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Segmented } from "@/components/messaging/plan-editor";

type ReportLang = "en" | "es";

/**
 * The team's controls above a pay report (never printed): which pay period,
 * which language, and Save as PDF. Staff words, so plain English. (no-print,
 * not print:hidden: globals.css also hides print:hidden on screen.)
 */
export function ReportToolbar({
  creatorId,
  teamName,
  seeName,
  periods,
  period,
  lang,
  creatorLang,
  fileName,
}: {
  creatorId: string;
  teamName: string;
  /** The name on the report (the name they see) */
  seeName: string;
  periods: { key: string; label: string }[];
  period: string;
  lang: ReportLang;
  creatorLang: ReportLang;
  /** The PDF's name: the document title while printing */
  fileName: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (next: { period?: string; lang?: ReportLang }) => {
    const q = new URLSearchParams({ period: next.period ?? period, lang: next.lang ?? lang });
    start(() => router.replace(`?${q.toString()}`, { scroll: false }));
  };

  const savePdf = () => {
    const was = document.title;
    document.title = fileName;
    const restore = () => {
      document.title = was;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
  };

  const langLabel = (l: ReportLang) => `${l === "es" ? "Español" : "English"}${l === creatorLang ? " (theirs)" : ""}`;

  return (
    <div className="no-print" aria-busy={pending || undefined}>
      <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-5">
        <div className="min-w-0">
          <Link
            href={`/dashboard/creators/${creatorId}`}
            className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {teamName}
          </Link>
          <h1 className="mt-1 text-[22px] font-bold leading-tight text-ink">Pay report</h1>
          <p className="mt-0.5 text-[13px] text-ink-2">
            Ready to send: it says {seeName === teamName ? "their name" : `"${seeName}", the name they see`}, and days are in
            their time zone.
          </p>
        </div>
        <Button onClick={savePdf} className="gap-2">
          <FileDown className="h-4 w-4" aria-hidden />
          Save as PDF
        </Button>
      </div>
      <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center gap-x-4 gap-y-3 pb-5">
        <div className="flex items-center gap-2 text-sm text-ink-2">
          <span id="period-l">Pay period</span>
          <Select value={period} onValueChange={(v) => go({ period: v })}>
            <SelectTrigger aria-labelledby="period-l" className="h-10 w-[230px] md:h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {periods.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Segmented<ReportLang>
          label="Report language"
          value={lang}
          onChange={(l) => go({ lang: l })}
          options={[
            { id: creatorLang, label: langLabel(creatorLang) },
            { id: creatorLang === "es" ? "en" : "es", label: langLabel(creatorLang === "es" ? "en" : "es") },
          ]}
        />
        <p className="text-[13px] text-ink-2">In the print window, pick Save as PDF as the printer.</p>
      </div>
    </div>
  );
}
