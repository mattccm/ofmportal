import type { Metadata } from "next";
import { linkCardMetadata } from "@/lib/link-cards";
import { translate } from "@/lib/i18n";
import { requestLang } from "@/lib/i18n/server";

// The tab title in this device's language. The link preview stays English:
// chat apps fetch it, not the person.
export async function generateMetadata(): Promise<Metadata> {
  const lang = await requestLang();
  return {
    title: translate(lang, "Sign in"),
    ...linkCardMetadata("login"),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
