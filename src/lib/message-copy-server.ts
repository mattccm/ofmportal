/**
 * Database side of src/lib/message-copy.ts: the agency's wording lives in
 * Agency.settings.messageCopy ({ v: 1, messages: English changes from the
 * standard wording, es: Spanish changes }). Server only.
 */
import { db } from "./db";
import {
  DEFAULT_COPY_BY_LANG,
  LOOKED_UP_FILL_INS,
  overridesKey,
  readAllCopy,
  readCopy,
  toOverrides,
  usesFillIn,
  type AgencyCopy,
  type AgencyCopyByLang,
  type CopyValues,
  type MessageCopy,
} from "./message-copy";
import { teammatesFor } from "./assignments";
import { LANGS, langOf, listOf, translate, type Lang } from "./i18n";

// Per-process cache: a bulk send words hundreds of messages for one agency
const cache = new Map<string, { at: number; value: AgencyCopyByLang }>();
const TTL = 15_000;

async function loadAll(agencyId: string | undefined, fresh: boolean): Promise<AgencyCopyByLang> {
  const key = agencyId ?? "*";
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.value;
  const agency = agencyId
    ? await db.agency.findUnique({ where: { id: agencyId }, select: { settings: true } })
    : await db.agency.findFirst({ select: { settings: true } });
  const value = readAllCopy(agency?.settings);
  cache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * The wording for an agency, in one language (English unless asked). Without
 * an agencyId (senders that don't carry one) the sole agency is used: this is
 * a single-agency tool. Falls back to the defaults if it can't be read, so
 * sending never fails on wording.
 */
export async function loadMessageCopy(agencyId?: string, opts: { fresh?: boolean; lang?: Lang } = {}): Promise<AgencyCopy> {
  const lang = opts.lang ?? "en";
  try {
    return (await loadAll(agencyId, !!opts.fresh))[lang];
  } catch (error) {
    console.error("Failed to load message wording:", error);
    return DEFAULT_COPY_BY_LANG[lang];
  }
}

/** The wording in every language (Reminders > Wording) */
export async function loadAllMessageCopy(agencyId?: string, opts: { fresh?: boolean } = {}): Promise<AgencyCopyByLang> {
  try {
    return await loadAll(agencyId, !!opts.fresh);
  } catch (error) {
    console.error("Failed to load message wording:", error);
    return Object.fromEntries(LANGS.map((l) => [l, DEFAULT_COPY_BY_LANG[l]])) as AgencyCopyByLang;
  }
}

/** Writes one language's wording into Agency.settings.messageCopy, keeping the other languages and settings keys */
export async function saveMessageCopy(agencyId: string, copy: AgencyCopy, lang: Lang = "en"): Promise<AgencyCopy> {
  const agency = await db.agency.findUnique({ where: { id: agencyId }, select: { settings: true } });
  const settings = (agency?.settings && typeof agency.settings === "object" ? agency.settings : {}) as Record<string, unknown>;
  const current = settings.messageCopy && typeof settings.messageCopy === "object" ? (settings.messageCopy as Record<string, unknown>) : {};
  const stored = { ...current, v: 1, [overridesKey(lang)]: toOverrides(copy, lang) };
  await db.$executeRaw`UPDATE "Agency" SET "settings" = jsonb_set(COALESCE("settings", '{}'::jsonb), '{messageCopy}', ${JSON.stringify(stored)}::jsonb, true), "updatedAt" = NOW() WHERE "id" = ${agencyId}`;
  cache.clear();
  return readCopy({ messageCopy: stored }, lang);
}

/**
 * The language a creator's messages go in, found from where a sender is
 * sending (their email or phone). English when it isn't a creator, or they
 * haven't chosen one.
 */
export async function creatorLangFor(to: { email?: string | null; phone?: string | null; agencyId?: string | null }): Promise<Lang> {
  if (!to.email && !to.phone) return "en";
  try {
    const where = to.email
      ? { email: { equals: to.email, mode: "insensitive" as const } }
      : { phone: to.phone! };
    const creator = await db.creator.findFirst({
      where: { ...where, ...(to.agencyId ? { agencyId: to.agencyId } : {}), language: { not: null } },
      select: { language: true },
    });
    return langOf(creator?.language);
  } catch (error) {
    console.error("Failed to look up a creator's language:", error);
    return "en";
  }
}

const PRIORITY_WORD: Record<string, string> = { LOW: "Low", NORMAL: "Normal", HIGH: "High", URGENT: "Urgent" };

/** The request id inside a portal link (/portal/<creator>/requests/<id> or /creator/requests/<id>) */
export function requestIdFromLink(link: string | null | undefined): string | null {
  const m = link?.match(/\/requests\/([A-Za-z0-9_-]+)(?:[/?#]|$)/);
  return m ? m[1] : null;
}

/**
 * Fill-ins a sender doesn't carry (template, priority, number of items, who
 * looks after the creator), looked up only when the wording uses them.
 * Never throws: a lookup that fails leaves those fill-ins empty.
 */
export async function lookedUpFillIns(
  copy: MessageCopy,
  opts: { requestId?: string | null; link?: string | null; lang?: Lang }
): Promise<Partial<CopyValues>> {
  if (!usesFillIn(copy, LOOKED_UP_FILL_INS)) return {};
  const lang = opts.lang ?? "en";
  // Without the request, "who looks after them" still reads naturally
  const theTeam = translate(lang, "the team");
  const fallback: Partial<CopyValues> = usesFillIn(copy, ["teamMember"]) ? { teamMember: theTeam } : {};
  const requestId = opts.requestId ?? requestIdFromLink(opts.link);
  if (!requestId) return fallback;
  try {
    const r = await db.contentRequest.findUnique({
      where: { id: requestId },
      select: { agencyId: true, creatorId: true, urgency: true, fields: true, template: { select: { name: true } } },
    });
    if (!r) return fallback;
    const out: Partial<CopyValues> = {
      templateName: r.template?.name ?? "",
      priority: PRIORITY_WORD[r.urgency] ? translate(lang, PRIORITY_WORD[r.urgency]) : "",
      itemCount: String(Array.isArray(r.fields) ? r.fields.length : 0),
    };
    if (usesFillIn(copy, ["teamMember"])) {
      const ids = await teammatesFor(r.agencyId, r.creatorId);
      const people = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: "asc" } }) : [];
      const firsts = people.map((p) => (p.name || "").trim().split(/\s+/)[0]).filter(Boolean);
      out.teamMember = firsts.length === 0 ? theTeam : listOf(lang, firsts);
    }
    return out;
  } catch (error) {
    console.error("Failed to look up message fill-ins:", error);
    return fallback;
  }
}
