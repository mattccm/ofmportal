"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FileText, Image as ImageIcon, RefreshCw, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDay, useViewerTimeZone } from "@/components/title-wall";
import { localDay, zonedParts } from "@/lib/due";
import { statusWord } from "@/components/portal/creator-words";
import { useLang } from "@/components/i18n/language-provider";
import type { Lang, T } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ForwardedItem {
  type: string;
  id: string;
  data?: { id: string; originalName?: string; title?: string; status?: string };
}

interface ChatMessage {
  id: string;
  content: string;
  createdAt: string;
  /** true when the creator wrote it */
  mine: boolean;
  /** The team member's first name ("Sam") */
  from?: string;
  forwardedContent?: ForwardedItem[];
  /** Shown straight away while it sends; failed: it didn't */
  pending?: boolean;
  failed?: boolean;
}

interface RequestThread {
  id: string;
  title: string;
  status: string;
  messages: ChatMessage[];
}

const DESKTOP = "(min-width: 1024px)";

/** True from 1024px: the list and the conversation sit side by side */
function useDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false
  );
}

/* Every moment here reads in the creator's own time zone */
function timeOf(iso: string, tz: string) {
  const z = zonedParts(new Date(iso), tz);
  return `${String(z.hour).padStart(2, "0")}:${String(z.minute).padStart(2, "0")}`;
}

function dayKey(iso: string, tz: string) {
  return localDay(iso, tz);
}

function dayLabel(iso: string, tz: string, t: T, lang: Lang) {
  const now = Date.now();
  const k = dayKey(iso, tz);
  if (k === dayKey(new Date(now).toISOString(), tz)) return t("Today");
  if (k === dayKey(new Date(now - 86_400_000).toISOString(), tz)) return t("Yesterday");
  return formatDay(iso, tz, lang);
}

function token() {
  try {
    return localStorage.getItem("creatorToken") || "";
  } catch {
    return "";
  }
}

/** Who wrote it: "You", or the team member's first name */
function senderName(m: ChatMessage, t: T) {
  return m.mine ? t("You") : m.from || t("Your team");
}

/** A request's status word, in the creator's language */
function statusOf(status: string, t: T, lang: Lang) {
  return statusWord(status, lang) ?? t("Open");
}

/** The conversation, oldest first, with a day line where the day changes */
function Timeline({ messages, emptyText }: { messages: ChatMessage[]; emptyText: string }) {
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  if (messages.length === 0) {
    return <p className="mt-6 text-center text-[15px] leading-normal text-ink-2">{emptyText}</p>;
  }
  return (
    <ol className="mt-4 space-y-3" aria-label={t("Messages")}>
      {messages.map((m, i) => {
        const newDay = i === 0 || dayKey(messages[i - 1].createdAt, tz) !== dayKey(m.createdAt, tz);
        return (
          <li key={m.id}>
            {newDay && (
              <p className="mb-3 mt-5 text-center text-[13px] font-medium text-ink-2 first:mt-0">
                {dayLabel(m.createdAt, tz, t, lang)}
              </p>
            )}
            <div className={cn("flex flex-col", m.mine ? "items-end" : "items-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-[12px] px-3.5 py-2.5 lg:max-w-[70%]",
                  m.mine ? "bg-tile-hi" : "bg-tile",
                  m.pending && "opacity-70"
                )}
              >
                {m.content && (
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-normal">{m.content}</p>
                )}
                {m.forwardedContent && m.forwardedContent.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {m.forwardedContent.map((item, idx) => (
                      <li
                        key={`${item.id}-${idx}`}
                        className="flex items-center gap-2 rounded-md bg-well px-2.5 py-2 text-[14px]"
                      >
                        {item.type === "request" ? (
                          <>
                            <FileText className="size-4 shrink-0 text-icon" aria-hidden="true" />
                            {item.data?.id ? (
                              <Link href={`/creator/requests/${item.data.id}`} className="truncate underline underline-offset-[3px]">
                                {item.data?.title || t("A request")}
                              </Link>
                            ) : (
                              <span className="truncate">{item.data?.title || t("A request")}</span>
                            )}
                          </>
                        ) : (
                          <>
                            {/* No thumbnail here: previews stay out of the chat */}
                            <ImageIcon className="size-4 shrink-0 text-icon" aria-hidden="true" />
                            <span className="truncate">{item.data?.originalName || t("A file")}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className={cn("mt-1 text-[13px]", m.failed ? "text-late" : "text-ink-2")}>
                {m.failed ? t("Didn't send") : m.pending ? t("Sending…") : `${senderName(m, t)} · ${timeOf(m.createdAt, tz)}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The composer. On a desktop it is docked at the bottom of the conversation
 * panel. On a phone it is part of the page after the newest message, held
 * above the tab bar while scrolling back (sticky). While typing (data-typing,
 * set by the creator frame) it's an ordinary block: a phone scrolls a focused
 * box above the keyboard itself, where a box pinned to the screen can end up
 * under the keyboard or, on iPhones, not show what's typed.
 */
function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  docked = false,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  docked?: boolean;
}) {
  const { t } = useLang();
  const form = (
    <form
      className={cn(
        docked
          ? "border-t border-line"
          : "sticky z-30 -mx-4 mt-4 border-t border-line bg-ground bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] sm:bottom-0 [[data-typing]_&]:static"
      )}
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <div
        className={cn(
          "flex items-end gap-2 py-3",
          docked
            ? "px-4"
            : "mx-auto max-w-[560px] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:max-w-[720px]"
        )}
      >
        <label htmlFor="composer" className="sr-only">
          {placeholder}
        </label>
        <Textarea
          id="composer"
          rows={1}
          // Typing on a phone: the newest messages just above the box
          onFocus={() => {
            if (!docked) requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
          }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends on a keyboard; Shift+Enter is a new line
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(hover: hover)").matches) {
              e.preventDefault();
              onSend();
            }
          }}
          className={cn("max-h-36 resize-none", docked ? "min-h-11 py-2.5" : "min-h-12 py-3")}
        />
        <Button
          type="submit"
          className={cn("shrink-0 px-4 text-[15px]", docked ? "h-11" : "h-12")}
          // The message shows in the conversation straight away (sending), so no spinner here
          disabled={!value.trim()}
        >
          <Send />
          {t("Send")}
        </Button>
      </div>
    </form>
  );
  return form;
}

export default function CreatorMessagesPage() {
  const router = useRouter();
  const tz = useViewerTimeZone();
  const { t, lang } = useLang();
  const desktop = useDesktop();
  const [view, setView] = useState<"team" | "requests">("team");
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamFailed, setTeamFailed] = useState(false);
  const [teamMessages, setTeamMessages] = useState<ChatMessage[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threads, setThreads] = useState<RequestThread[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const scrolledFor = useRef<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  // quiet: a background check (no error state); peek: don't mark the team's messages read
  const fetchTeam = useCallback(async ({ quiet = false, peek = false }: { quiet?: boolean; peek?: boolean } = {}) => {
    if (!quiet) setTeamFailed(false);
    try {
      const res = await fetch(`/api/portal/inbox${peek ? "?peek=1" : ""}`, { headers: { "x-creator-token": token() } });
      if (!res.ok) throw new Error("inbox");
      const data = await res.json();
      const list: Array<{
        id: string;
        content: string;
        createdAt: string;
        isFromCreator: boolean;
        sender?: { name?: string } | null;
        forwardedContent?: ForwardedItem[];
      }> = data.messages || [];
      const server = list.map((m) => ({
        id: m.id,
        content: m.content,
        createdAt: m.createdAt,
        mine: m.isFromCreator,
        from: m.sender?.name,
        forwardedContent: m.forwardedContent,
      }));
      // Keep any still sending or that didn't send (they aren't on the server yet)
      setTeamMessages((prev) => [...server, ...prev.filter((m) => m.pending || m.failed)]);
    } catch {
      if (!quiet) setTeamFailed(true);
    } finally {
      setTeamLoading(false);
    }
  }, []);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/portal/requests", { headers: { "x-creator-token": token() } });
      if (!res.ok) throw new Error("requests");
      const requests: Array<{ id: string; title: string; status: string }> = await res.json();
      const withMessages = await Promise.all(
        requests.map(async (r) => {
          try {
            // The side-effect-free comments endpoint (the request detail route
            // marks the request viewed and signs upload previews)
            const c = await fetch(`/api/portal/requests/${r.id}/comments`, { headers: { "x-creator-token": token() } });
            const data = c.ok ? await c.json() : [];
            const comments: Array<{ id: string; content: string; createdAt: string; isAgency: boolean; user?: { name: string } }> =
              Array.isArray(data) ? data : [];
            return {
              id: r.id,
              title: r.title,
              status: r.status,
              messages: comments.map((m) => ({
                id: m.id,
                content: m.content,
                createdAt: m.createdAt,
                mine: !m.isAgency,
                from: m.isAgency ? m.user?.name : undefined,
              })),
            };
          } catch {
            return { id: r.id, title: r.title, status: r.status, messages: [] };
          }
        })
      );
      // Conversations first (most recent message first), then the open requests without one
      withMessages.sort((a, b) => {
        const la = a.messages.at(-1)?.createdAt;
        const lb = b.messages.at(-1)?.createdAt;
        if (la && lb) return new Date(lb).getTime() - new Date(la).getTime();
        if (la) return -1;
        if (lb) return 1;
        return 0;
      });
      setThreads(withMessages);
    } catch {
      setThreads([]);
    } finally {
      setThreadsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token() || !localStorage.getItem("creatorId")) {
      router.push("/login");
      return;
    }
    fetchTeam();
    fetchThreads();
  }, [router, fetchTeam, fetchThreads]);

  // One request's comments, for the thread that's open
  const refreshThread = useCallback(async (id: string) => {
    try {
      const c = await fetch(`/api/portal/requests/${id}/comments`, { headers: { "x-creator-token": token() } });
      if (!c.ok) return;
      const data = await c.json();
      const comments: Array<{ id: string; content: string; createdAt: string; isAgency: boolean; user?: { name: string } }> = Array.isArray(data) ? data : [];
      setThreads((prev) =>
        prev.map((t) =>
          t.id === id && comments.length >= t.messages.filter((m) => !m.id.startsWith("local-")).length
            ? {
                ...t,
                messages: comments.map((m) => ({
                  id: m.id,
                  content: m.content,
                  createdAt: m.createdAt,
                  mine: !m.isAgency,
                  from: m.isAgency ? m.user?.name : undefined,
                })),
              }
            : t
        )
      );
    } catch {
      /* the next check tries again */
    }
  }, []);

  // Replies from the team arrive without a refresh: check every few seconds
  // while this page is in front (the team conversation is only marked read
  // when it's the one open)
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible" || !token()) return;
      void fetchTeam({ quiet: true, peek: view !== "team" });
      if (view === "requests" && selectedId) void refreshThread(selectedId);
    };
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [fetchTeam, refreshThread, view, selectedId]);

  const selected = threads.find((t) => t.id === selectedId) || null;
  const visibleMessages = view === "team" ? teamMessages : selected?.messages || [];
  const conversationKey = view === "team" ? "team" : selectedId;

  // Open a conversation at its latest message; follow new ones as they arrive.
  // A phone scrolls the page; a desktop scrolls the conversation panel.
  useLayoutEffect(() => {
    if (!conversationKey || (view === "team" && teamLoading)) return;
    const first = scrolledFor.current !== conversationKey;
    scrolledFor.current = conversationKey;
    const behavior: ScrollBehavior = first ? "auto" : "smooth";
    if (desktop) {
      const el = threadRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior });
    } else {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    }
  }, [conversationKey, visibleMessages.length, view, teamLoading, desktop]);

  // The message shows straight away and the box clears; if it doesn't send,
  // it's marked and the words go back in the box
  const sendTeam = async () => {
    const text = draft.trim();
    if (!text) return;
    const temp = `local-${Date.now()}`;
    setTeamMessages((prev) => [...prev, { id: temp, content: text, createdAt: new Date().toISOString(), mine: true, pending: true }]);
    setDraft("");
    try {
      const res = await fetch("/api/portal/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-creator-token": token() },
        body: JSON.stringify({ content: text }),
      });
      if (!res.ok) throw new Error("send");
      const data = await res.json();
      const sent: ChatMessage = {
        id: data.message.id,
        content: data.message.content,
        createdAt: data.message.createdAt,
        mine: true,
        forwardedContent: data.message.forwardedContent,
      };
      // (a background check may have brought it in already)
      setTeamMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev.filter((m) => m.id !== temp) : prev.map((m) => (m.id === temp ? sent : m))));
    } catch {
      setTeamMessages((prev) => prev.map((m) => (m.id === temp ? { ...m, pending: false, failed: true } : m)));
      setDraft((d) => d || text);
      toast.error(t("Your message didn't send. It's back in the box: check your connection and send it again."));
    }
  };

  const sendRequest = async () => {
    const text = draft.trim();
    if (!text || !selected) return;
    const threadId = selected.id;
    const temp = `local-${Date.now()}`;
    const mark = (patch: Partial<ChatMessage>) =>
      setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, messages: t.messages.map((m) => (m.id === temp ? { ...m, ...patch } : m)) } : t)));
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, { id: temp, content: text, createdAt: new Date().toISOString(), mine: true, pending: true }] } : t))
    );
    setDraft("");
    try {
      const res = await fetch(`/api/portal/requests/${threadId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-creator-token": token() },
        body: JSON.stringify({ content: text }),
      });
      if (!res.ok) throw new Error("send");
      mark({ pending: false });
    } catch {
      mark({ pending: false, failed: true });
      setDraft((d) => d || text);
      toast.error(t("Your message didn't send. It's back in the box: check your connection and send it again."));
    }
  };

  const openTeam = () => {
    setView("team");
    setSelectedId(null);
  };
  const openThread = (id: string) => {
    setView("requests");
    setSelectedId(id);
  };

  const lastFromTeam = [...teamMessages].reverse().find((m) => !m.mine);
  const teamLede = lastFromTeam
    ? t("Your conversation with your team. {name} last wrote {day}.", {
        name: lastFromTeam.from || t("Your team"),
        day: formatDay(lastFromTeam.createdAt, tz, lang),
      })
    : t("Your conversation with your team. Ask anything, any time.");

  const teamEmpty = t("No messages yet. Write to your team below; they usually reply the same day.");
  const threadEmpty = t("No messages about this request yet. Ask anything below.");

  const teamState = teamLoading ? (
    <div className="mt-5 space-y-3" role="status" aria-label={t("Loading messages")}>
      <Skeleton className="h-16 w-3/4" />
      <Skeleton className="ml-auto h-12 w-2/3" />
      <Skeleton className="h-20 w-4/5" />
    </div>
  ) : teamFailed ? (
    <div className="mt-5 rounded-[10px] bg-tile p-4">
      <p className="text-[15px]">{t("Your messages didn't load. Check your connection, then try again.")}</p>
      <Button variant="outline" className="mt-3 h-11 md:h-9" onClick={() => { setTeamLoading(true); fetchTeam(); }}>
        <RefreshCw aria-hidden="true" />
        {t("Try again")}
      </Button>
    </div>
  ) : null;

  /* ---------- Desktop: the conversation list beside the open conversation ---------- */
  if (desktop) {
    const lastTeam = teamMessages.at(-1);
    return (
      <div className="px-6 pt-10">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em]">{t("Messages")}</h1>
        <p className="mt-1 text-[15px] leading-normal text-ink-2">
          {t("Your team, and notes on each request. Enter sends; Shift+Enter adds a new line.")}
        </p>

        <div className="mt-6 grid h-[calc(100dvh-11rem)] min-h-[480px] grid-cols-[minmax(260px,320px)_minmax(0,1fr)] overflow-hidden rounded-[10px] border border-line">
          <nav aria-label={t("Conversations")} className="flex min-h-0 flex-col border-r border-line bg-tile">
            <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
              <li>
                <ConversationItem
                  current={view === "team"}
                  onClick={openTeam}
                  icon={<Users className="size-4 text-icon" aria-hidden="true" />}
                  title={t("Your team")}
                  preview={lastTeam ? `${senderName(lastTeam, t)}: ${lastTeam.content}` : t("No messages yet")}
                  when={lastTeam ? formatDay(lastTeam.createdAt, tz, lang) : undefined}
                />
              </li>
              <li aria-hidden="true" className="px-3 pb-1 pt-3 text-[13px] font-medium text-ink-2">
                {t("About a request")}
              </li>
              {threadsLoading ? (
                <li className="space-y-2 px-1" role="status" aria-label={t("Loading requests")}>
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </li>
              ) : threads.length === 0 ? (
                <li className="px-3 py-2 text-[14px] leading-normal text-ink-2">
                  {t("No open requests. When your team sends one, you can write about it here.")}
                </li>
              ) : (
                threads.map((th) => {
                  const last = th.messages.at(-1);
                  return (
                    <li key={th.id}>
                      <ConversationItem
                        current={view === "requests" && selectedId === th.id}
                        onClick={() => openThread(th.id)}
                        icon={<FileText className="size-4 text-icon" aria-hidden="true" />}
                        title={th.title}
                        preview={
                          last
                            ? `${senderName(last, t)}: ${last.content}`
                            : t("{status} · no messages yet", { status: statusOf(th.status, t, lang) })
                        }
                        when={last ? formatDay(last.createdAt, tz, lang) : undefined}
                      />
                    </li>
                  );
                })
              )}
            </ul>
          </nav>

          <section aria-labelledby="thread-h" className="flex min-h-0 flex-col">
            <header className="flex min-h-16 items-center gap-3 border-b border-line px-5 py-3">
              <div className="min-w-0 flex-1">
                <h2 id="thread-h" className="truncate text-[17px] font-semibold leading-snug">
                  {view === "team" ? t("Your team") : selected ? selected.title : t("About a request")}
                </h2>
                <p className="truncate text-[14px] text-ink-2">
                  {view === "team"
                    ? teamLede
                    : selected
                      ? statusOf(selected.status, t, lang)
                      : t("Choose a request on the left.")}
                </p>
              </div>
              {view === "requests" && selected && (
                <Button asChild variant="outline" className="shrink-0">
                  <Link href={`/creator/requests/${selected.id}`}>{t("Open the request")}</Link>
                </Button>
              )}
            </header>

            <div ref={threadRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
              {view === "team"
                ? teamState ?? <Timeline messages={teamMessages} emptyText={teamEmpty} />
                : selected
                  ? <Timeline messages={selected.messages} emptyText={threadEmpty} />
                  : null}
            </div>

            {view === "team" && !teamLoading && !teamFailed && (
              <Composer docked value={draft} onChange={setDraft} onSend={sendTeam} placeholder={t("Message your team")} />
            )}
            {view === "requests" && selected && (
              <Composer
                docked
                value={draft}
                onChange={setDraft}
                onSend={sendRequest}
               
                placeholder={t("Message your team about this request")}
              />
            )}
          </section>
        </div>
      </div>
    );
  }

  /* ---------- Phone and tablet: one conversation at a time ---------- */
  const inThread = view === "requests" && !!selected;
  // Switching: the team conversation opens at its newest message (the layout
  // effect above), the list of requests at the top
  const switchTo = (key: "team" | "requests") => {
    setView(key);
    setSelectedId(null);
    if (key === "requests") requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };
  return (
    <div className="px-4 pt-5">
      {!inThread && (
        <>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">{t("Messages")}</h1>
          <p className="mt-1 text-[15px] leading-normal text-ink-2">
            {view === "team" ? teamLede : t("Notes on each request, between you and your team.")}
          </p>
        </>
      )}

      {/* Held under the top bar, so switching never means scrolling back up a long conversation */}
      <div className={cn("sticky top-14 z-20 -mx-4 bg-ground px-4 pb-2 pt-2", inThread ? "-mt-3" : "mt-2")}>
        <div className="inline-flex rounded-[var(--tw-r-ctl)] bg-well p-1" role="group" aria-label={t("Conversations")}>
          {(
            [
              ["team", t("Your team")],
              ["requests", t("About a request")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => switchTo(key)}
              className={cn(
                "min-h-11 rounded-md px-3.5 text-[14px] font-medium transition-colors md:min-h-9",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                view === key ? "!bg-tile-hi text-ink" : "text-ink-2 hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {inThread && selected && (
        <>
          <button
            type="button"
            onClick={() => switchTo("requests")}
            className="-ml-1 mt-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-[15px] text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            {t("All requests")}
          </button>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">{selected.title}</h1>
          <p className="mt-1 text-[15px] text-ink-2">
            {statusOf(selected.status, t, lang)} ·{" "}
            <Link href={`/creator/requests/${selected.id}`} className="text-ink underline underline-offset-[3px]">
              {t("Open the request")}
            </Link>
          </p>
        </>
      )}

      {view === "team" &&
        (teamState ?? (
          <>
            <Timeline messages={teamMessages} emptyText={teamEmpty} />
            <Composer value={draft} onChange={setDraft} onSend={sendTeam} placeholder={t("Message your team")} />
          </>
        ))}

      {view === "requests" && !selected && (
        <section aria-label={t("Requests")} className="mt-5">
          {threadsLoading ? (
            <div className="space-y-2" role="status" aria-label={t("Loading requests")}>
              <Skeleton className="h-[72px] w-full" />
              <Skeleton className="h-[72px] w-full" />
            </div>
          ) : threads.length === 0 ? (
            <p className="text-[15px] leading-normal text-ink-2">
              {t("No open requests. When your team sends one, you can write about it here.")}
            </p>
          ) : (
            <ul className="space-y-2">
              {threads.map((th) => {
                const last = th.messages.at(-1);
                return (
                  <li key={th.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(th.id)}
                      className="flex w-full items-center gap-3 rounded-[10px] bg-tile p-4 text-left transition-colors hover:bg-tile-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-semibold">{th.title}</span>
                        <span className="mt-0.5 block truncate text-[14px] text-ink-2">
                          {last
                            ? `${senderName(last, t)}: ${last.content}`
                            : t("{status} · no messages yet", { status: statusOf(th.status, t, lang) })}
                        </span>
                      </span>
                      {last && <span className="shrink-0 text-[13px] text-ink-2">{formatDay(last.createdAt, tz, lang)}</span>}
                      <ChevronRight className="size-4 shrink-0 text-icon" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {view === "requests" && selected && (
        <>
          <Timeline messages={selected.messages} emptyText={threadEmpty} />
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={sendRequest}
           
            // One line beside Send on a phone
            placeholder={t("Message about this request")}
          />
        </>
      )}
    </div>
  );
}

/** A row in the desktop conversation list */
function ConversationItem({
  current,
  onClick,
  icon,
  title,
  preview,
  when,
}: {
  current: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  preview: string;
  when?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? "true" : undefined}
      className={cn(
        "flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        current ? "bg-tile-hi text-ink" : "hover:bg-tile-hi"
      )}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</span>
          {when && <span className="shrink-0 text-[12px] text-ink-2">{when}</span>}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-ink-2">{preview}</span>
      </span>
    </button>
  );
}
