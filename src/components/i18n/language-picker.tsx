"use client";

/**
 * English · Español, each written in its own language so whoever can't read
 * the current one still finds theirs. Switches this device at once; `onPick`
 * also saves it somewhere (a creator's profile).
 */
import * as React from "react";
import { LANGS, LANG_NAMES, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useLang } from "./language-provider";

export function LanguagePicker({
  onPick,
  className,
  size = "md",
}: {
  /** Called after the switch; a throw switches back */
  onPick?: (lang: Lang) => Promise<void> | void;
  className?: string;
  size?: "sm" | "md";
}) {
  const { lang, setLang, t } = useLang();
  const [busy, setBusy] = React.useState(false);

  const pick = async (next: Lang) => {
    if (next === lang || busy) return;
    const before = lang;
    setLang(next);
    if (!onPick) return;
    setBusy(true);
    try {
      await onPick(next);
    } catch {
      setLang(before);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="group"
      aria-label={t("Language")}
      aria-busy={busy || undefined}
      className={cn("inline-flex rounded-[8px] bg-well p-0.5", className)}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => void pick(l)}
          className={cn(
            "rounded-[7px] font-semibold text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-ring",
            size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-10 px-3.5 text-sm md:h-9",
            lang === l && "bg-tile-hi text-ink"
          )}
        >
          {LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
