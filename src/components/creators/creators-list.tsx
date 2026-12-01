"use client";

import * as React from "react";
import Link from "next/link";
import { MessageSquare, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFlipLayout } from "@/components/title-wall";
import { cn } from "@/lib/utils";
import { fmtPercent } from "@/lib/accountability";
import type { CreatorStatus } from "./insights";
import { EmptyLine, Initials, Pill, UnreadCount } from "./people-ui";
import { CreatorInviteActions, type CreatorInviteUiState } from "./creator-invite-actions";

export interface CreatorTile {
  id: string;
  name: string;
  /** null when the viewer's role can't see it */
  email: string | null;
  phone: string | null;
  /** Creator groups, shown to the team as tags (never to the creator) */
  groups: { id: string; name: string; color: string | null }[];
  /** This week's overdue ticker for a salaried creator; null without one (or without the permission) */
  ticker: { percent: number; strikes: number; capped: boolean } | null;
  /** Commission still to invoice ("$624.68"); null when nothing is open (or without the permission) */
  toInvoice: string | null;
  archived: boolean;
  inviteStatus: string;
  /** Set until the creator accepts: the invite's state and when its link expires */
  invite?: { state: CreatorInviteUiState; expiresAt: string | null } | null;
  /** "SMS and email · Sydney · last seen 5 days ago" (sits after the name) */
  meta: string;
  /** One sentence: "2 active, on time 8 of 9, usually 2 days early." */
  sentence: string;
  status: CreatorStatus;
  unread: number;
  owed: number;
  activeCount: number;
  lastSeen: string | null;
  onTimeRate: number | null;
  finished: number;
  onTime: number;
}

type SortKey = "chase" | "seen" | "ontime" | "name";
const SORTS: { key: SortKey; label: string; cmp: (a: CreatorTile, b: CreatorTile) => number }[] = [
  {
    key: "chase",
    label: "Most to chase first",
    cmp: (a, b) =>
      b.owed - a.owed || (a.lastSeen ?? "").localeCompare(b.lastSeen ?? "") || a.name.localeCompare(b.name),
  },
  { key: "seen", label: "Last seen longest ago", cmp: (a, b) => (a.lastSeen ?? "").localeCompare(b.lastSeen ?? "") },
  {
    key: "ontime",
    label: "Lowest on-time rate",
    cmp: (a, b) => (a.onTimeRate ?? 2) - (b.onTimeRate ?? 2) || b.finished - a.finished,
  },
  { key: "name", label: "Name A to Z", cmp: (a, b) => a.name.localeCompare(b.name) },
];

export function CreatorsList({
  creators,
  canManageInvites = false,
  canInvite = true,
  canMessage = true,
  canRequest = true,
  seeEmail = true,
  seeActivity = true,
}: {
  creators: CreatorTile[];
  canManageInvites?: boolean;
  /** The actions this person's role allows (the server checks them too) */
  canInvite?: boolean;
  canMessage?: boolean;
  canRequest?: boolean;
  /** Whether the role can see creators' email (search matches it only then) */
  seeEmail?: boolean;
  /** Whether the role can see when creators last signed in (the sort by it shows only then) */
  seeActivity?: boolean;
}) {
  const sorts = SORTS.filter((s) => seeActivity || s.key !== "seen");
  const [view, setView] = React.useState<"active" | "archived">("active");
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<SortKey>("chase");
  const gridRef = React.useRef<HTMLUListElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const capture = useFlipLayout(gridRef, "[data-creator]", [sort, view, query]);

  const activeCount = creators.filter((c) => !c.archived).length;
  const archivedCount = creators.length - activeCount;
  const inView = creators.filter((c) => (view === "archived" ? c.archived : !c.archived));
  const q = query.trim().toLowerCase();
  const shown = inView
    .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q))
    .sort(SORTS.find((s) => s.key === sort)!.cmp);

  // "/" focuses the search, like the other lists
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sortLabel = SORTS.find((s) => s.key === sort)!.label.toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative block w-full md:max-w-[360px]">
          <span className="sr-only">{seeEmail ? "Search creators by name or email" : "Search creators by name"}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-icon" aria-hidden="true" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => {
              capture();
              setQuery(e.target.value);
            }}
            placeholder={seeEmail ? "Search by name or email" : "Search by name"}
            className="pl-9"
            type="search"
          />
        </label>
        <div className="flex items-center gap-2 md:ml-auto">
          <div role="group" aria-label="Show" className="inline-flex rounded-[8px] bg-well p-0.5">
            {(["active", "archived"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => {
                  capture();
                  setView(v);
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-[7px] px-3 text-sm font-medium text-ink-2 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-8",
                  view === v && "bg-tile-hi text-ink"
                )}
              >
                {v === "active" ? "Active" : "Archived"}
                <span className="tabular-nums text-ink-2">{v === "active" ? activeCount : archivedCount}</span>
              </button>
            ))}
          </div>
          <Select
            value={sort}
            onValueChange={(v) => {
              capture();
              setSort(v as SortKey);
            }}
          >
            <SelectTrigger className="w-full md:w-[220px]" aria-label="Sort creators">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sorts.map((s) => (
                <SelectItem key={s.key} value={s.key}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-sm text-ink-2" aria-live="polite">
        {q ? (
          <>
            <b className="font-semibold text-ink">{shown.length}</b> of {inView.length} {view} creators match
            &ldquo;{query.trim()}&rdquo;
          </>
        ) : (
          <>
            <b className="font-semibold text-ink">{inView.length}</b> {view} {inView.length === 1 ? "creator" : "creators"}, {sortLabel}
          </>
        )}
      </p>

      {shown.length === 0 ? (
        q ? (
          <EmptyLine>
            No {view} creator matches &ldquo;{query.trim()}&rdquo;.{" "}
            <button
              type="button"
              className="font-medium text-ink underline decoration-ctl-hi underline-offset-[3px] hover:decoration-ink"
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
            >
              Clear the search
            </button>
          </EmptyLine>
        ) : view === "archived" ? (
          <EmptyLine>No archived creators. Archiving a creator from their profile moves them here, and it can be undone.</EmptyLine>
        ) : (
          <EmptyLine>
            {canInvite ? (
              <>
                No creators yet. <Link className="font-medium text-ink underline underline-offset-[3px]" href="/dashboard/creators/invite">Invite a creator</Link> to send them their first request, or import a list from a CSV.
              </>
            ) : (
              "No creators to show yet. Creators your role covers appear here once they are added."
            )}
          </EmptyLine>
        )
      ) : (
        <ul ref={gridRef} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">
          {shown.map((c) => (
            <li key={c.id} data-creator={c.id}>
              <CreatorCard c={c} canManageInvites={canManageInvites} canMessage={canMessage} canRequest={canRequest} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CreatorCard({
  c,
  canManageInvites,
  canMessage,
  canRequest,
}: {
  c: CreatorTile;
  canManageInvites: boolean;
  canMessage: boolean;
  canRequest: boolean;
}) {
  // Until they accept, the card's second action is the invite (copy, email, new link, cancel)
  const showInvite = !c.archived && !!c.invite && canManageInvites;

  return (
    <article
      aria-labelledby={`cr-${c.id}`}
      className="relative flex h-full flex-col gap-3 rounded-[10px] bg-tile p-4 transition-colors hover:bg-tile-hi sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
            <Link
              id={`cr-${c.id}`}
              href={`/dashboard/creators/${c.id}`}
              className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-[10px] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
            >
              {c.name}
            </Link>
          </h2>
          {c.meta && <p className="mt-1 text-[13px] text-ink-2">{c.meta}</p>}
        </div>
        <Initials name={c.name} />
      </div>
      <p className="text-[15px] leading-snug text-ink">{c.sentence}</p>
      {c.ticker && (
        <p className="text-[13px] text-ink-2">
          Overdue ticker:{" "}
          <span className={cn("font-semibold tabular-nums", c.ticker.percent > 0 ? "text-late" : "text-ink")}>
            {c.ticker.percent > 0 ? `−${fmtPercent(c.ticker.percent)}` : "0%"}
          </span>{" "}
          this week
          {c.ticker.strikes > 0 ? ` (${c.ticker.strikes} late)` : ""}
        </p>
      )}
      {c.toInvoice && (
        <p className="text-[13px] text-ink-2">
          To invoice: <span className="font-semibold tabular-nums text-ink">{c.toInvoice}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone={c.status.tone}>{c.status.label}</Pill>
        {c.groups.map((g) => (
          <span
            key={g.id}
            className="inline-flex h-[22px] items-center gap-1.5 rounded-[6px] border border-ctl px-2 text-[12.5px] font-semibold text-ink-2"
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-ink-2" style={g.color ? { backgroundColor: g.color } : undefined} />
            <span className="sr-only">Group: </span>
            {g.name}
          </span>
        ))}
      </div>
      {(canMessage || (showInvite && c.invite) || (!c.archived && canRequest)) && (
      <div className="relative z-[1] mt-auto flex flex-wrap gap-2 pt-1">
        {canMessage && (
          <Button asChild variant="outline" size="sm">
            <Link
              href={`/dashboard/messages?creatorId=${c.id}`}
              aria-label={`Message ${c.name}${c.unread ? `, ${c.unread} unread` : ""}`}
            >
              <MessageSquare aria-hidden="true" />
              Message
              <UnreadCount n={c.unread} />
            </Link>
          </Button>
        )}
        {showInvite && c.invite ? (
          <CreatorInviteActions
            creatorId={c.id}
            name={c.name}
            email={c.email}
            state={c.invite.state}
            expiresAt={c.invite.expiresAt}
          />
        ) : (
          !c.archived &&
          canRequest && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/dashboard/requests/new?creatorId=${c.id}`} aria-label={`New request for ${c.name}`}>
                <Plus aria-hidden="true" />
                New request
              </Link>
            </Button>
          )
        )}
      </div>
      )}
    </article>
  );
}

export default CreatorsList;
