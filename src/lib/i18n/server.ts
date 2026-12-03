/**
 * The language of a page before anyone signs in: the device's choice (the
 * "lang" cookie), else the browser's Accept-Language, else English.
 * Server only.
 */
import { cookies, headers } from "next/headers";
import { DEFAULT_LANG, LANG_COOKIE, langFromHeader, readLang, type Lang } from "./index";

export async function requestLang(): Promise<Lang> {
  try {
    const chosen = readLang((await cookies()).get(LANG_COOKIE)?.value);
    if (chosen) return chosen;
    return langFromHeader((await headers()).get("accept-language")) ?? DEFAULT_LANG;
  } catch {
    // Outside a request (build time): English
    return DEFAULT_LANG;
  }
}
