/**
 * The creator side in the creator's own language.
 *
 * English is written in the code as it reads: t("Upload a new take"). Every
 * other language looks that English up in its dictionary (src/lib/i18n/es),
 * so a sentence with no translation yet still reads, in English, instead of
 * breaking. Fill-ins are {name}: t("Next: {field}, then {n} more.", { field, n }).
 * Plurals are two sentences picked in code: t(n === 1 ? "1 field" : "{n} fields", { n }).
 *
 * Where the language comes from:
 *  - signed-in creators: Creator.language (they pick it in Settings; staff
 *    can set it on the creator; null until either does, and the portal then
 *    saves the phone's language the first time they open it)
 *  - before sign-in: the "lang" cookie this device chose, else the browser's
 *    Accept-Language
 *  - emails and texts: Creator.language, English when it's not set
 *
 * The staff side stays English: the dashboard layout pins it.
 * `node scripts/check-translations.mjs` lists t("…") calls with no Spanish.
 */
import { ES } from "./es";

export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";

/** Each language in its own words, for pickers */
export const LANG_NAMES: Record<Lang, string> = { en: "English", es: "Español" };

/** The cookie that remembers this device's choice (read by the server before sign-in) */
export const LANG_COOKIE = "lang";

const DICTS: Record<Exclude<Lang, "en">, Readonly<Record<string, string>>> = { es: ES };

/** "es", "es-MX", "ES_ar" → "es". Anything we don't have → null */
export function readLang(v: unknown): Lang | null {
  if (typeof v !== "string") return null;
  const base = v.trim().toLowerCase().split(/[-_]/)[0];
  return (LANGS as readonly string[]).includes(base) ? (base as Lang) : null;
}

/** The language to write in: a stored or chosen one, else English */
export function langOf(v: unknown): Lang {
  return readLang(v) ?? DEFAULT_LANG;
}

/** The most wanted language we have, from an Accept-Language header ("es-MX,es;q=0.9,en;q=0.8") */
export function langFromHeader(header: string | null | undefined): Lang | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag, weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((r) => r.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const r of ranked) {
    const lang = readLang(r.tag);
    if (lang) return lang;
  }
  return null;
}

export type Vars = Record<string, string | number>;
/** Translate one English sentence into the current language */
export type T = (text: string, vars?: Vars) => string;

const FILL = /\{(\w+)\}/g;

/** Put the {fill-ins} in. Unknown ones stay as written. */
export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(FILL, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

/** The sentence in this language (English when there's no translation yet) */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  const out = lang === "en" ? text : (DICTS[lang][text] ?? text);
  return interpolate(out, vars);
}

/** True when this language has its own words for the sentence (English always does) */
export function hasTranslation(lang: Lang, text: string): boolean {
  return lang === "en" || Object.prototype.hasOwnProperty.call(DICTS[lang], text);
}

const translators = new Map<Lang, T>();

/** A t() bound to one language, for code outside React (emails, texts, helpers) */
export function translator(lang: Lang): T {
  let t = translators.get(lang);
  if (!t) {
    t = (text, vars) => translate(lang, text, vars);
    translators.set(lang, t);
  }
  return t;
}

/** The Intl locale for dates and numbers written in this language */
export function intlLocale(lang: Lang): string {
  return lang === "es" ? "es" : "en-US";
}

/** "Jade, Fer and Sam" / "Jade, Fer y Sam" */
export function listOf(lang: Lang, items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  const and = lang === "es" ? "y" : "and";
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}
