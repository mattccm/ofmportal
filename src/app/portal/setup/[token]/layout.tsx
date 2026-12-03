import type { Metadata } from "next";
import { linkCardMetadata } from "@/lib/link-cards";
import { translate } from "@/lib/i18n";
import { requestLang } from "@/lib/i18n/server";

// A creator's invite link: generic, never indexed, and the link (a bearer
// secret) never leaks as a referrer. Chat apps show the creator card.
// The tab title is in this device's language; the card stays English.
export async function generateMetadata(): Promise<Metadata> {
  const lang = await requestLang();
  return {
    title: translate(lang, "Set up your portal"),
    referrer: "no-referrer",
    robots: { index: false, follow: false },
    ...linkCardMetadata("creator"),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
