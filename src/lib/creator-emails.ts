import { chip, ctaButton, escapeHtml, infoCard, linkFallback, note, paragraphs, renderEmail, requestTile, textFooter, type EmailBranding } from "./email-layout";
import { DEFAULT_COPY_BY_LANG, SEVERAL_REQUESTS_SUBJECT_BY_LANG, fill, sampleValues, type CopyKey, type CopyValues, type MessageCopy } from "./message-copy";
import { translator, type Lang } from "./i18n";

/**
 * The emails creators get, built from the agency's wording (message-copy.ts)
 * inside the fixed layout (email-layout.ts). Pure: email.ts sends these and
 * Reminders > Wording previews them, so the preview is the real thing.
 * `lang` is the creator's language: the wording comes in it already, and the
 * fixed lines around it (notes, labels, chips, footer) follow it here.
 */

export interface ComposedEmail {
  subject: string;
  html: string;
  text: string;
}

const vals = (v: CopyValues) => v as unknown as Record<string, string>;
const test = (subject: string, isTest?: boolean) => (isTest ? `[TEST] ${subject}` : subject);

function build(opts: {
  copy: MessageCopy;
  values: CopyValues;
  branding: EmailBranding;
  subject?: string;
  isTest?: boolean;
  /** Under the heading, in the cover (safe HTML) */
  coverFoot?: string;
  /** Blocks between the message and the button (safe HTML), and their plain text */
  middle?: { html: string; text: string };
  link?: string;
  /** Show the paste-this-link box under the button */
  fallback?: boolean;
  /** Fixed notes after the button (plain text) */
  notes?: string[];
  lang?: Lang;
}): ComposedEmail {
  const lang = opts.lang ?? "en";
  const v = vals(opts.values);
  const subject = test(fill(opts.subject ?? opts.copy.subject, v).trim(), opts.isTest);
  const heading = fill(opts.copy.heading, v).trim();
  const body = fill(opts.copy.body, v).trim();
  const button = fill(opts.copy.button, v).trim();
  const notes = opts.notes ?? [];

  const content = [
    paragraphs(body),
    opts.middle?.html ?? "",
    opts.link ? ctaButton(opts.link, button) : "",
    opts.link && opts.fallback ? linkFallback(opts.link, lang) : "",
    ...notes.map((n) => note(escapeHtml(n))),
  ].join("\n");

  const text =
    [heading, body, opts.middle?.text ?? "", opts.link ? `${button}: ${opts.link}` : "", ...notes].filter(Boolean).join("\n\n") +
    textFooter(opts.branding, lang);

  return { subject, html: renderEmail({ subject, branding: opts.branding, heading, coverFoot: opts.coverFoot, content, lang }), text };
}

export function composeInviteEmail(copy: MessageCopy, values: CopyValues & { link: string }, branding: EmailBranding, lang: Lang = "en"): ComposedEmail {
  const t = translator(lang);
  return build({
    copy,
    values,
    branding,
    link: values.link,
    fallback: true,
    notes: [t("For your security, this link works once and expires in 7 days."), t("Weren't expecting this? You can ignore this email.")],
    lang,
  });
}

export function composeNewRequestEmail(
  copy: MessageCopy,
  values: CopyValues & { link: string; requestTitle: string; dueDate: string },
  branding: EmailBranding,
  opts: { count?: number; lang?: Lang } = {}
): ComposedEmail {
  const lang = opts.lang ?? "en";
  const t = translator(lang);
  const several = (opts.count ?? 1) > 1;
  const meta = values.dueDate ? t(several ? "First due {day}" : "Due {day}", { day: values.dueDate }) : undefined;
  return build({
    copy,
    values,
    branding,
    subject: several && copy.subject === DEFAULT_COPY_BY_LANG[lang]["request.new"].subject ? SEVERAL_REQUESTS_SUBJECT_BY_LANG[lang] : undefined,
    middle: { html: requestTile({ title: values.requestTitle, meta }), text: [values.requestTitle, meta].filter(Boolean).join("\n") },
    link: values.link,
    lang,
  });
}

export function composeReminderEmail(
  copy: MessageCopy,
  values: CopyValues & { link: string; requestTitle: string; dueDate: string },
  branding: EmailBranding,
  opts: { daysUntilDue: number; customMessage?: string; isTest?: boolean; lang?: Lang }
): ComposedEmail {
  const lang = opts.lang ?? "en";
  const t = translator(lang);
  const overdue = opts.daysUntilDue < 0;
  const today = opts.daysUntilDue === 0;
  const tileChip = overdue ? chip("overdue", lang) : today ? chip({ word: t("Due today") }) : undefined;
  const custom = opts.customMessage?.trim();
  const due = values.dueDate ? t("Due {day}", { day: values.dueDate }) : "";
  const noteLabel = t("A note from the team");
  return build({
    copy,
    values,
    branding,
    isTest: opts.isTest,
    middle: {
      html: (custom ? infoCard(escapeHtml(custom).replace(/\n/g, "<br>"), noteLabel) : "") + requestTile({ title: values.requestTitle, meta: due || undefined, chip: tileChip }),
      text: [custom ? `${noteLabel}:\n${custom}` : "", values.requestTitle, due].filter(Boolean).join("\n"),
    },
    link: values.link,
    lang,
  });
}

export function composeChangesEmail(
  copy: MessageCopy,
  values: CopyValues & { link: string; requestTitle: string; feedback: string },
  branding: EmailBranding,
  lang: Lang = "en"
): ComposedEmail {
  const feedback = values.feedback.trim();
  const label = translator(lang)("What to change");
  return build({
    copy,
    values,
    branding,
    coverFoot: chip("changes", lang),
    middle: {
      html: requestTile({ title: values.requestTitle, note: feedback ? { label, html: escapeHtml(feedback).replace(/\n/g, "<br>") } : undefined }),
      text: [values.requestTitle, feedback ? `${label}:\n${feedback}` : ""].filter(Boolean).join("\n\n"),
    },
    link: values.link,
    lang,
  });
}

export function composeApprovedEmail(
  copy: MessageCopy,
  values: CopyValues & { requestTitle: string; link?: string },
  branding: EmailBranding,
  lang: Lang = "en"
): ComposedEmail {
  return build({
    copy,
    values,
    branding,
    coverFoot: chip("approved", lang),
    middle: { html: requestTile({ title: values.requestTitle }), text: values.requestTitle },
    link: values.link,
    lang,
  });
}

/** One message filled with sample values: the Wording preview and test emails */
export function composeSample(
  key: CopyKey,
  copy: MessageCopy,
  branding: EmailBranding,
  opts: { isTest?: boolean; appUrl?: string; lang?: Lang } = {}
): ComposedEmail {
  const lang = opts.lang ?? "en";
  const base = opts.appUrl ?? "https://portal.of-m.com";
  const v = { ...sampleValues(key, 3, lang), agencyName: branding.agencyName };
  const requestTitle = v.requestTitle ?? "Weekend story set";
  const dueDate = v.dueDate ?? "Fri 3 Nov";
  const link = `${base}/creator/requests`;
  let email: ComposedEmail;
  switch (key) {
    case "invite":
      email = composeInviteEmail(copy, { ...v, link: `${base}/portal/setup/sample-link` }, branding, lang);
      break;
    case "request.new":
      email = composeNewRequestEmail(copy, { ...v, requestTitle, dueDate, link }, branding, { lang });
      break;
    case "reminder.before":
    case "reminder.dueToday":
    case "reminder.overdue": {
      const daysUntilDue = key === "reminder.before" ? 3 : key === "reminder.dueToday" ? 0 : -2;
      email = composeReminderEmail(copy, { ...v, requestTitle, dueDate, link }, branding, { daysUntilDue, lang });
      break;
    }
    case "request.changes":
      email = composeChangesEmail(
        copy,
        {
          ...v,
          requestTitle,
          link,
          feedback:
            lang === "es"
              ? "¿Podrías volver a grabar el segundo clip con luz de día y recortar el primero a 15 segundos?"
              : "Could you re-shoot the second clip in daylight, and trim the first one to 15 seconds?",
        },
        branding,
        lang
      );
      break;
    case "request.approved":
      email = composeApprovedEmail(copy, { ...v, requestTitle, link: `${base}/creator/dashboard` }, branding, lang);
      break;
  }
  return opts.isTest ? { ...email, subject: `[TEST] ${email.subject}` } : email;
}
