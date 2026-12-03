import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { translate } from "@/lib/i18n";
import { requestLang } from "@/lib/i18n/server";

// Deliberately generic: request titles can be explicit, and tab titles show
// up in browser history, task switchers and screen shares.
export async function generateMetadata(): Promise<Metadata> {
  const lang = await requestLang();
  return {
    title: { absolute: translate(lang, "Request · {product}", { product: BRAND.productName }) },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
