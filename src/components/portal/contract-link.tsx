"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { PayType } from "@/lib/accountability";
import { useLang } from "@/components/i18n/language-provider";
import type { T } from "@/lib/i18n";

/** PAY_TYPE_LABEL ("Salary", "Commission", "Other") in the creator's language */
export function payTypeWord(type: PayType, t: T): string {
  return type === "salary" ? t("Salary") : type === "commission" ? t("Commission") : t("Other");
}

/**
 * "Your contract" on the creator's Settings page: only when they have a
 * contract their team lets them read.
 */
export function ContractLink({ sectionClassName, headingClassName }: { sectionClassName?: string; headingClassName?: string }) {
  const { t } = useLang();
  const [type, setType] = useState<PayType | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("creatorToken");
    if (!token) return;
    let live = true;
    fetch("/api/portal/contract", { headers: { "x-creator-token": token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.contract && setType(d.contract.type))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!type) return null;
  return (
    <section aria-labelledby="contract-link-h" className={sectionClassName}>
      <h2 id="contract-link-h" className={headingClassName}>
        {t("Your contract")}
      </h2>
      <Link
        href="/creator/contract"
        className="flex min-h-14 items-center gap-3 rounded-[var(--tw-r-tile)] bg-tile p-4 transition-colors hover:bg-tile-hi focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{payTypeWord(type, t)}</span>
          <span className="block text-[14px] text-ink-2">{t("Your pay, paydays and every clause, with what each has come to.")}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-icon" aria-hidden="true" />
      </Link>
    </section>
  );
}
