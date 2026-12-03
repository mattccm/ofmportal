/**
 * date-fns in the creator's language:
 *   format(d, "MMM d", { locale: dateFnsLocale(lang) })
 *   formatDistanceToNow(d, { addSuffix: true, locale: dateFnsLocale(lang) })
 */
import { es } from "date-fns/locale/es";
import { enUS } from "date-fns/locale/en-US";
import type { Locale } from "date-fns";
import type { Lang } from "./index";

export function dateFnsLocale(lang: Lang): Locale {
  return lang === "es" ? es : enUS;
}
