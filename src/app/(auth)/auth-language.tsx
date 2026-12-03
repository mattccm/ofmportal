"use client";

/**
 * The language bits of the sign-in frame. They live here, not in the
 * (server) layout, so the picker switches them at once, with no reload.
 *
 * Register and join are staff-only and stay English, like the dashboard:
 * no picker there, and the tagline keeps its English.
 */
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { translator } from "@/lib/i18n";
import { useLang } from "@/components/i18n/language-provider";
import { LanguagePicker } from "@/components/i18n/language-picker";

const ENGLISH = translator("en");

function useStaffOnly(): boolean {
  const pathname = usePathname();
  return !!pathname && /^\/(register|join)(\/|$)/.test(pathname);
}

export function AuthLanguagePicker({ className }: { className?: string }) {
  if (useStaffOnly()) return null;
  return <LanguagePicker size="sm" className={className} />;
}

export function AuthTagline() {
  const { t: deviceT } = useLang();
  const t = useStaffOnly() ? ENGLISH : deviceT;
  return <>{t("Requests, uploads and review for {brand} and its creators, in one place.", { brand: BRAND.name })}</>;
}
