/**
 * The creator portal's own words for request and field states, shared by the
 * creator home, requests list and request page so they always say the same
 * thing. Creator language: "submitted", "in review", "a new take", "to do".
 * The creator never sees the agency's short name here: people are named by
 * first name, the agency is "your team".
 */
import { fieldSummary, formatDay, type FieldSummary } from "@/components/title-wall";
import type { CreatorFieldStateRow } from "@/lib/creator-field-states";
import { translator, type Lang } from "@/lib/i18n";

export const ACTIONABLE = new Set(["PENDING", "IN_PROGRESS", "NEEDS_REVISION"]);
/** Submitted and waiting for review */
export const IN_REVIEW = new Set(["SUBMITTED", "UNDER_REVIEW"]);

/** Field rows mapped onto the Title Wall's strip type */
export function toStrip(rows: CreatorFieldStateRow[] | undefined): FieldSummary[] {
  return (rows || []).map((r) => ({ id: r.id, name: r.name, state: r.state, unsent: r.unsent }));
}

/**
 * "1 of 3 approved · 1 not sent yet · 1 waiting for review · 1 needs changes · 2 to do",
 * the shared field vocabulary in the creator's words
 */
export function creatorSummary(rows: CreatorFieldStateRow[] | undefined, lang: Lang = "en"): string {
  const list = rows || [];
  if (list.length === 0) return translator(lang)("No fields listed");
  return fieldSummary(toStrip(list), "creator", lang);
}

/** "Sent Mon 19 Oct", in the viewer's time zone */
export function sentLine(createdAt: string | Date, tz?: string, lang: Lang = "en"): string {
  return translator(lang)("Sent {day}", { day: formatDay(new Date(createdAt), tz, lang) });
}

export interface NextStep {
  /** One sentence: what to do next */
  sentence: string;
  /** The primary action's label */
  cta: string;
  /** Field to jump to on the request page */
  fieldId?: string;
  /** The reviewer's note when a new take is needed */
  note?: string;
}

/**
 * The one next action on a request the creator still has to finish.
 * Order: a new take that was asked for, then the fields still to do, then submitting.
 */
export function nextStep(
  rows: CreatorFieldStateRow[] | undefined,
  feedback?: Record<string, { feedback?: string } | undefined> | null,
  lang: Lang = "en"
): NextStep {
  const t = translator(lang);
  const list = rows || [];
  const changes = list.filter((r) => r.state === "changes");
  if (changes.length > 0) {
    const f = changes[0];
    return {
      sentence:
        changes.length > 1
          ? t("Next: a new take of {field}, and {n} more.", { field: f.name, n: changes.length - 1 })
          : t("Next: a new take of {field}.", { field: f.name }),
      cta: t("Upload a new take"),
      fieldId: f.id,
      note: feedback?.[f.id]?.feedback || undefined,
    };
  }
  // overdue (required) fields first, then the rest in the request's order
  const toDo = list
    .filter((r) => r.state === "waiting" || r.state === "overdue")
    .sort((a, b) => Number(b.state === "overdue") - Number(a.state === "overdue"));
  if (toDo.length > 0) {
    const f = toDo[0];
    const rest = toDo.length - 1;
    const sentence =
      rest === 0
        ? t("Next: {field}, the last thing to do.", { field: f.name })
        : rest === 1
          ? t("Next: {field}, then 1 more field.", { field: f.name })
          : t("Next: {field}, then {n} more fields.", { field: f.name, n: rest });
    // the button opens this one field, so it names it
    const cta = t(f.kind === "text" ? "Write {field}" : "Upload {field}", { field: f.name.toLowerCase() });
    return { sentence, cta, fieldId: f.id };
  }
  return {
    sentence: t("Everything is in. Submit it when you're happy with it."),
    cta: t("Submit"),
  };
}

/** One word for a request's status, as the creator sees it */
export const STATUS_WORD: Record<string, string> = {
  PENDING: "To do",
  IN_PROGRESS: "In progress",
  NEEDS_REVISION: "Needs changes",
  SUBMITTED: "In review",
  UNDER_REVIEW: "In review",
};

/** STATUS_WORD in the creator's language */
export function statusWord(status: string, lang: Lang = "en"): string | undefined {
  const word = STATUS_WORD[status];
  return word ? translator(lang)(word) : undefined;
}
