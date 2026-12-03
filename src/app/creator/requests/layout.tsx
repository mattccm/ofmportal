import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { translate } from "@/lib/i18n";
import { requestLang } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await requestLang();
  return { title: { absolute: `${translate(lang, "My requests")} · ${BRAND.productName}` } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
