"use client";

import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutDashboard, Upload } from "lucide-react";
import { ErrorShell } from "@/components/errors/error-shell";
import { useLang } from "@/components/i18n/language-provider";

// Root 404. Creator URLs only get the creator home; anything else is neutral
// (the visitor may be staff or a creator), so both entry points are offered.
export default function NotFound() {
  const { t } = useLang();
  const pathname = usePathname();
  const creator = !!pathname && /^\/(creator|portal)(\/|$)/.test(pathname);

  const goBack = () => {
    if (window.history.length > 1) window.history.back();
  };

  return (
    <ErrorShell
      fullScreen
      eyebrow="404"
      title={t("Page not found")}
      message={t("The page you're looking for doesn't exist or has been moved.")}
      primaryAction={{ label: t("Creator portal"), href: "/creator/dashboard", icon: Upload }}
      secondaryAction={
        creator
          ? { label: t("Go back"), onClick: goBack, icon: ArrowLeft }
          : { label: t("Staff dashboard"), href: "/dashboard", icon: LayoutDashboard }
      }
      extraActions={creator ? undefined : [{ label: t("Go back"), onClick: goBack, icon: ArrowLeft }]}

    />
  );
}
