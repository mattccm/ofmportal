"use client";

import { ArrowLeft, Home } from "lucide-react";
import { ErrorShell } from "@/components/errors/error-shell";
import { useLang } from "@/components/i18n/language-provider";

// Creator-area 404: only ever points back into the creator app.
export default function CreatorNotFound() {
  const { t } = useLang();
  return (
    <ErrorShell
      eyebrow="404"
      title={t("Page not found")}
      message={t("This page doesn't exist. Your requests are all on your home screen.")}
      primaryAction={{ label: t("Go to your requests"), href: "/creator/dashboard", icon: Home }}
      secondaryAction={{
        label: t("Go back"),
        icon: ArrowLeft,
        onClick: () => {
          if (window.history.length > 1) window.history.back();
        },
      }}
    />
  );
}
