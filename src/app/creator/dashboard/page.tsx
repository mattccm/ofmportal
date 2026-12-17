"use client";

import { PhoneSetup } from "@/components/portal/phone-setup";
import { OverdueTicker } from "@/components/portal/overdue-ticker";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Upload, Send, PenLine, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Shelf, TitleCard, formatDay, formatDueOn, formatStamp, timeLeft, useViewerTimeZone } from "@/components/title-wall";
import { RequestCover } from "@/components/portal/request-cover";
import { RequestRow } from "@/components/portal/request-row";
import type { CreatorFieldStateRow } from "@/lib/creator-field-states";
import { useLang } from "@/components/i18n/language-provider";
import type { Lang, T } from "@/lib/i18n";
import {
  ACTIONABLE,
  IN_REVIEW,
  creatorSummary,
  nextStep,
  sentLine,
  toStrip,
} from "@/components/portal/creator-words";

// Approved, cancelled and archived requests never reach the creator
type RequestStatus = "PENDING" | "IN_PROGRESS" | "SUBMITTED" | "UNDER_REVIEW" | "NEEDS_REVISION";

interface CreatorRequest {
  id: string;
  title: string;
  dueDate: string | null;
  /** The due day everyone sees */
  dueOn?: string | null;
  status: RequestStatus;
  createdAt: string;
  submittedAt?: string | null;
  updatedAt?: string;
  fieldStates?: CreatorFieldStateRow[];
  fieldSubmissions?: Record<string, { status: string; feedback?: string }> | null;
  unreadFeedbackCount?: number;
}

interface InboxPeek {
  last: { content: string; createdAt: string; fromCreator: boolean; sender?: string } | null;
  unread: number;
}

/** Most urgent first: overdue (most late first), then the nearest due, then undated */
function byUrgency(a: CreatorRequest, b: CreatorRequest) {
  const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
  const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
  if (da !== db) return da - db;
  // same due (or both undated): a requested new take comes first
  return Number(b.status === "NEEDS_REVISION") - Number(a.status === "NEEDS_REVISION");
}

function formatMoment(iso: string, tz: string, lang: Lang) {
  return formatStamp(iso, tz, lang);
}

/** "1 request", "3 requests" */
function requestCount(n: number, t: T) {
  return n === 1 ? t("1 request") : t("{n} requests", { n });
}

export default function CreatorDashboardPage() {
  const router = useRouter();
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [requests, setRequests] = useState<CreatorRequest[]>([]);
  const [inbox, setInbox] = useState<InboxPeek | null>(null);

  const load = useCallback(async () => {
    const token = localStorage.getItem("creatorToken");
    if (!token || !localStorage.getItem("creatorId")) {
      router.push("/login");
      return;
    }
    setFailed(false);
    try {
      const [reqRes, inboxRes] = await Promise.all([
        fetch("/api/portal/requests", { headers: { "x-creator-token": token } }),
        // peek=1 reads the conversation without marking anything read
        fetch("/api/portal/inbox?peek=1", { headers: { "x-creator-token": token } }).catch(() => null),
      ]);
      if (!reqRes.ok) throw new Error("requests");
      setRequests(await reqRes.json());

      if (inboxRes?.ok) {
        const data = await inboxRes.json();
        const msgs: Array<{ content: string; createdAt: string; isFromCreator: boolean; sender?: { name?: string } | null }> =
          data.messages || [];
        const m = msgs[msgs.length - 1];
        setInbox({
          last: m
            ? { content: m.content, createdAt: m.createdAt, fromCreator: m.isFromCreator, sender: m.sender?.name }
            : null,
          unread: data.unreadCount ?? 0,
        });
      } else {
        setInbox({ last: null, unread: 0 });
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <HomeSkeleton />;

  if (failed) {
    return (
      <div className="px-4 pt-6 lg:px-6 lg:pt-10">
        <h1 className="text-[22px] font-semibold leading-tight lg:text-[26px]">{t("Your requests")}</h1>
        <div className="mt-4 max-w-[560px] rounded-[10px] bg-tile p-4">
          <p className="text-[15px]">{t("Your requests didn't load. Check your connection, then try again.")}</p>
          <Button variant="outline" className="mt-3 h-11 md:h-9" onClick={() => { setLoading(true); load(); }}>
            <RefreshCw aria-hidden="true" />
            {t("Try again")}
          </Button>
        </div>
      </div>
    );
  }

  const toDo = requests.filter((r) => ACTIONABLE.has(r.status)).sort(byUrgency);
  const inReview = requests.filter((r) => IN_REVIEW.has(r.status)).sort(byUrgency);
  const featured = toDo[0];
  const others = toDo.slice(1);

  const fieldsLeft = (r: CreatorRequest) =>
    (r.fieldStates || []).filter((f) => f.state === "waiting" || f.state === "overdue" || f.state === "changes").length;

  let lede: string;
  if (featured) {
    const due = featured.dueDate ? timeLeft(featured.dueDate, undefined, undefined, lang) : null;
    const left = fieldsLeft(featured);
    const n = toDo.length;
    const one = n === 1;
    // "3 open requests, due Mon 3 Aug." then "2 fields still to do."
    const first = !due
      ? one
        ? t("1 open request.")
        : t("{n} open requests.", { n })
      : due.late
        ? one
          ? t("1 open request, {late}.", { late: due.text })
          : t("{n} open requests, {late}.", { n, late: due.text })
        : one
          ? t("1 open request, due {day}.", { day: formatDueOn(featured.dueOn ?? featured.dueDate, lang) })
          : t("{n} open requests, due {day}.", { n, day: formatDueOn(featured.dueOn ?? featured.dueDate, lang) });
    const rest =
      left === 0 ? t("Everything is uploaded.") : left === 1 ? t("1 field still to do.") : t("{n} fields still to do.", { n: left });
    lede = `${first} ${rest}`;
  } else if (inReview.length > 0) {
    lede =
      inReview.length === 1
        ? t("Nothing to upload. 1 request is in review.")
        : t("Nothing to upload. {n} requests are in review.", { n: inReview.length });
  } else {
    lede = t("Nothing to upload right now. New requests appear here.");
  }

  return (
    <div className="px-4 pt-5 lg:px-6 lg:pt-10">
      <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em] lg:text-[26px]">{t("Your requests")}</h1>
      <p className="mt-1 text-[15px] leading-normal text-ink-2">{lede}</p>

      {/* From 1024px: the featured request and its next action on the left; messages and the rest on the right */}
      <div className="lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:items-start lg:gap-10">
        {featured ? (
          <FeaturedRequest request={featured} onSubmitted={load} />
        ) : (
          <div className="mt-5 rounded-[10px] bg-tile p-4 lg:mt-0 lg:p-6">
            <p className="text-[15px] font-semibold">{t("You're all caught up")}</p>
            <p className="mt-1 text-[14px] leading-normal text-ink-2">
              {t(
                "When your team sends you a request, it shows up here with what to upload and when it's due. You'll also get a notification. Once a request is approved, it leaves your list."
              )}
            </p>
            <Button asChild variant="outline" className="mt-3 h-11 md:h-9">
              <Link href="/creator/messages">{t("Message your team")}</Link>
            </Button>
          </div>
        )}

        <div className="lg:space-y-9">
          <PhoneSetup />
          <OverdueTicker />
          {inbox && <MessagesPeek inbox={inbox} />}
          {others.length > 0 && (
            <SideList id="also-side" title={t("Also to do")} sub={requestCount(others.length, t)} requests={others} />
          )}
          {inReview.length > 0 && (
            <SideList id="review-side" title={t("In review")} sub={t("Submitted, waiting for review")} requests={inReview} />
          )}
        </div>
      </div>

      {/* Phone and tablet: the rest as shelves of title cards */}
      {others.length > 0 && (
        <Shelf
          title={t("Also to do")}
          sub={requestCount(others.length, t)}
          className="mt-9 sm:[&_.tw-shelf-item]:[--per:1.6] lg:hidden"
        >
          {others.map((r) => (
            <TitleCard
              audience="creator"
              key={r.id}
              title={r.title}
              creator={t("Sent {day}", { day: formatDay(r.createdAt, tz, lang) })}
              due={r.dueDate}
              fields={toStrip(r.fieldStates)}
              meta={creatorSummary(r.fieldStates, lang)}
              href={`/creator/requests/${r.id}`}
            />
          ))}
        </Shelf>
      )}

      {inReview.length > 0 && (
        <Shelf
          title={t("In review")}
          sub={t("Submitted, waiting for review")}
          className="mt-9 sm:[&_.tw-shelf-item]:[--per:1.6] lg:hidden"
        >
          {inReview.map((r) => (
            <TitleCard
              audience="creator"
              key={r.id}
              title={r.title}
              creator={t("Sent {day}", { day: formatDay(r.createdAt, tz, lang) })}
              timeText={r.submittedAt ? t("Submitted {day}", { day: formatDay(r.submittedAt, tz, lang) }) : t("Submitted")}
              fields={toStrip(r.fieldStates)}
              meta={creatorSummary(r.fieldStates, lang)}
              href={`/creator/requests/${r.id}`}
            />
          ))}
        </Shelf>
      )}
    </div>
  );
}

/** Desktop side column: the other requests as compact rows */
function SideList({ id, title, sub, requests }: { id: string; title: string; sub: string; requests: CreatorRequest[] }) {
  return (
    <section aria-labelledby={id} className="hidden lg:block">
      <div className="mb-2 flex min-h-8 items-baseline gap-3">
        <h2 id={id} className="text-[17px] font-semibold leading-snug">
          {title}
        </h2>
        <span className="truncate text-[14px] text-ink-2">{sub}</span>
      </div>
      <ul className="space-y-2">
        {requests.map((r) => (
          <li key={r.id}>
            <RequestRow request={r} compact />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The most urgent request, featured: its title as the cover, time left, the field strip and the next action */
function FeaturedRequest({ request: r, onSubmitted }: { request: CreatorRequest; onSubmitted: () => Promise<void> }) {
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const [submitting, setSubmitting] = useState(false);
  const rows = r.fieldStates || [];
  const strip = toStrip(rows);
  const step = nextStep(rows, r.fieldSubmissions, lang);
  const href = `/creator/requests/${r.id}${step.fieldId ? `#field-${step.fieldId}` : ""}`;
  // The icon follows the English action, whatever language the button reads in
  const cta = nextStep(rows, r.fieldSubmissions).cta;
  const submits = cta === "Submit";
  const Icon = submits ? Send : cta.startsWith("Write") ? PenLine : Upload;

  // Everything is in, so the button submits right here, as the request page's Submit does
  const submit = async () => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/portal/requests/${r.id}/submit`, {
        method: "POST",
        headers: { "x-creator-token": localStorage.getItem("creatorToken") || "" },
      });
      if (res.ok) toast.success(t("Submitted for review. You'll get a notification when it's reviewed."));
      else if (res.status === 400) toast.error(t("Upload something to submit."));
      else toast.error(t("This didn't submit. Check your connection and try again."));
      // the list shows where it stands now, either way
      await onSubmitted();
    } catch {
      toast.error(t("This didn't submit. Check your connection and try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RequestCover
      className="mt-5 lg:mt-0"
      size="lg"
      headingId="featured-title"
      title={r.title}
      href={`/creator/requests/${r.id}`}
      sentText={sentLine(r.createdAt, tz, lang)}
      due={r.dueDate}
      dueOn={r.dueOn}
      fields={strip}
      summary={creatorSummary(rows, lang)}
    >
      <p className="mt-4 text-[15px] leading-normal">{step.sentence}</p>
      {step.note && (
        <blockquote className="mt-2 max-w-[60ch] rounded-lg bg-well px-3 py-2.5 text-[15px] leading-normal">
          <span className="sr-only">{t("Your team said:")} </span>
          &ldquo;{step.note}&rdquo;
        </blockquote>
      )}

      <div className="mt-4 lg:flex lg:items-center lg:gap-4">
        {submits ? (
          <Button onClick={submit} disabled={submitting} className="h-12 w-full text-[15px] lg:h-11 lg:w-auto lg:px-6">
            {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Icon aria-hidden="true" />}
            {step.cta}
          </Button>
        ) : (
          <Button asChild className="h-12 w-full text-[15px] lg:h-11 lg:w-auto lg:px-6">
            <Link href={href}>
              <Icon aria-hidden="true" />
              {step.cta}
            </Link>
          </Button>
        )}
        {rows.length > 1 && (
          <Link
            href={`/creator/requests/${r.id}`}
            className="mt-2 inline-flex min-h-11 items-center text-[14px] font-medium text-ink-2 underline underline-offset-[3px] hover:text-ink lg:mt-0"
          >
            {t("See all {n} fields", { n: rows.length })}
          </Link>
        )}
      </div>
    </RequestCover>
  );
}

function MessagesPeek({ inbox }: { inbox: InboxPeek }) {
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const { last, unread } = inbox;
  return (
    <section aria-labelledby="peek-h" className="mt-9 lg:mt-0">
      <div className="mb-2 flex min-h-8 items-baseline gap-3">
        <h2 id="peek-h" className="text-[17px] font-semibold leading-snug">
          {t("Messages")}
        </h2>
        {unread > 0 && <span className="text-[14px] text-ink-2">{t("{n} unread", { n: unread })}</span>}
      </div>
      <Link
        href="/creator/messages"
        className="group block rounded-[10px] bg-tile p-4 transition-colors hover:bg-tile-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {last ? (
          <>
            <p className="flex items-baseline justify-between gap-3 text-[14px]">
              <span className="truncate font-semibold">{last.fromCreator ? t("You") : last.sender || t("Your team")}</span>
              <span className="shrink-0 text-ink-2">{formatMoment(last.createdAt, tz, lang)}</span>
            </p>
            <p className="mt-1 line-clamp-2 text-[15px] leading-normal">&ldquo;{last.content}&rdquo;</p>
            <p className="mt-2 flex items-center gap-1 text-[14px] text-ink-2 group-hover:text-ink">
              {unread > 0
                ? unread === 1
                  ? t("1 new message. Open the conversation")
                  : t("{n} new messages. Open the conversation", { n: unread })
                : last.fromCreator
                  ? t("You replied last. Open the conversation")
                  : t("Open the conversation")}
              <ChevronRight className="size-4" aria-hidden="true" />
            </p>
          </>
        ) : (
          <>
            <p className="text-[15px] leading-normal">{t("No messages yet. Ask your team anything about a request, any time.")}</p>
            <p className="mt-2 flex items-center gap-1 text-[14px] text-ink-2 group-hover:text-ink">
              {t("Write to your team")}
              <ChevronRight className="size-4" aria-hidden="true" />
            </p>
          </>
        )}
      </Link>
    </section>
  );
}

function HomeSkeleton() {
  const { t } = useLang();
  return (
    <div className="px-4 pt-5 lg:px-6 lg:pt-10" role="status" aria-label={t("Loading your requests")}>
      <Skeleton className="h-7 w-44" />
      <Skeleton className="mt-2 h-5 w-72 max-w-full" />
      <div className="lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:gap-10">
        <div className="mt-5 rounded-[10px] bg-tile p-4 lg:mt-0">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <Skeleton className="mt-5 h-10 w-40" />
          <Skeleton className="mt-5 h-3 w-full" />
          <Skeleton className="mt-6 h-12 w-full" />
        </div>
        <div>
          <Skeleton className="mt-9 h-5 w-40 lg:mt-0" />
          <Skeleton className="mt-3 h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
