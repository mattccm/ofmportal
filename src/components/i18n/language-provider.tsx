"use client";

/**
 * The language creator screens are written in (src/lib/i18n).
 *
 *   const { t, lang } = useLang();
 *   t("Upload a new take")                    → "Subir una nueva toma"
 *   t("Next: {field}.", { field: f.name })
 *
 * The root layout starts it from the device's choice (the "lang" cookie,
 * else the browser's language); the creator layout then switches to the
 * language saved on the creator. `pinned` providers can't be switched: the
 * dashboard pins English (staff screens stay English even where they share
 * a component with creators) and creator previews pin the creator's language.
 *
 * Outside any provider useLang() is English, so a shared component never needs one.
 */
import * as React from "react";
import { LANG_COOKIE, intlLocale, translator, type Lang, type T } from "@/lib/i18n";

interface LangContext {
  lang: Lang;
  t: T;
  /** The Intl locale for dates and numbers: "en-US" or "es" */
  locale: string;
  /** Switch this device (remembered in the "lang" cookie). No-op when pinned. */
  setLang: (lang: Lang) => void;
}

const ENGLISH: LangContext = { lang: "en", t: translator("en"), locale: intlLocale("en"), setLang: () => {} };

const Ctx = React.createContext<LangContext>(ENGLISH);

/** Remember this device's language for a year (read by the server before sign-in) */
export function rememberLang(lang: Lang) {
  try {
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  } catch {
    /* no cookies: it still switches for this visit */
  }
}

export function LanguageProvider({
  initial,
  pinned = false,
  children,
}: {
  initial: Lang;
  /** Always this language: setLang does nothing */
  pinned?: boolean;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = React.useState<Lang>(initial);

  // A pinned provider follows its prop (a preview of another creator) and
  // owns <html lang> while it's on screen: screen readers and the browser's
  // own translate offer read it. The root one's <html lang> comes from the
  // server and changes only through setLang.
  React.useEffect(() => {
    if (!pinned) return;
    setLangState(initial);
    document.documentElement.lang = initial;
  }, [pinned, initial]);

  const setLang = React.useCallback(
    (next: Lang) => {
      if (pinned) return;
      rememberLang(next);
      document.documentElement.lang = next;
      setLangState(next);
    },
    [pinned]
  );

  const value = React.useMemo<LangContext>(
    () => ({ lang, t: translator(lang), locale: intlLocale(lang), setLang }),
    [lang, setLang]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The current language, its t() and a way to switch it */
export function useLang(): LangContext {
  return React.useContext(Ctx);
}

/** Just t() */
export function useT(): T {
  return React.useContext(Ctx).t;
}

/**
 * A translated sentence with elements in it: the {fill-ins} become nodes.
 *   rich(t("Tap {share}, then Add to Home Screen."), { share: <b>{t("Share")}</b> })
 */
export function rich(sentence: string, nodes: Record<string, React.ReactNode>): React.ReactNode {
  const parts = sentence.split(/\{(\w+)\}/);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <React.Fragment key={i}>{part in nodes ? nodes[part] : `{${part}}`}</React.Fragment>
    ) : (
      part
    )
  );
}
