import { BRAND } from "./brand";
import { translator, type Lang } from "./i18n";

/**
 * Small wording helpers shared by the senders and the previews. The editable
 * wording itself lives in src/lib/message-copy.ts. Pure: safe in client
 * components.
 *
 * Lock-screen safe: none of these ever include the request title.
 */

/** "due in 3 days" / "due today" / "2 days overdue" ("vence en 3 días" / "vence hoy" / "lleva 2 días de atraso") */
export function reminderUrgencyText(daysUntilDue: number, lang: Lang = "en"): string {
  const t = translator(lang);
  if (daysUntilDue < 0) {
    const n = Math.abs(daysUntilDue);
    return t(n === 1 ? "1 day overdue" : "{n} days overdue", { n });
  }
  if (daysUntilDue === 0) return t("due today");
  return t(daysUntilDue === 1 ? "due in 1 day" : "due in {n} days", { n: daysUntilDue });
}

/** Texts greet by first name: friendlier, and it keeps them in one 160-character segment */
export function smsFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/** The SMS exactly as delivered: "CCM: Hi ..." */
export function withBrandPrefix(message: string): string {
  const trimmed = message.trimStart();
  if (trimmed.toLowerCase().startsWith(BRAND.name.toLowerCase())) return trimmed;
  return `${BRAND.name}: ${trimmed}`;
}
