import Link from "next/link";
import { Plus, FileUp, Users } from "lucide-react";
import { db } from "@/lib/db";
import { creatorWhere, getPageAccess, type Access } from "@/lib/access/server";
import { NoAccess } from "@/components/access/no-access";
import { Button } from "@/components/ui/button";
import { CreatorsList, type CreatorTile } from "@/components/creators/creators-list";
import { PageHead } from "@/components/creators/people-ui";
import { creatorInvite } from "@/lib/invites";
import { weekFiguresFor } from "@/lib/accountability-server";
import { toInvoiceFor } from "@/lib/payouts-server";
import { money } from "@/lib/accountability";
import {
  ACTIVE_STATUSES,
  ago,
  cityOf,
  contactLabel,
  creatorSentence,
  creatorStatus,
  deliverySummary,
  finishedPoints,
  plural,
  requestFields,
} from "@/components/creators/insights";

export const metadata = { title: "Creators" };

async function getCreatorTiles(access: Access, now: Date): Promise<CreatorTile[]> {
  const { agencyId, userId } = access;
  // Creator information this role may see; the rest never reaches the page
  const see = {
    email: access.has("creatorInfo.email"),
    phone: access.has("creatorInfo.phone"),
    preferences: access.has("creatorInfo.preferences"),
    location: access.has("creatorInfo.location"),
    activity: access.has("creatorInfo.activity"),
    invite: access.has("creatorInfo.invite"),
    contract: access.has("creatorInfo.contract"),
  };
  const creators = await db.creator.findMany({
    where: creatorWhere(access),
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      inviteStatus: true,
      inviteToken: true,
      inviteSentAt: true,
      createdAt: true,
      archivedAt: true,
      lastLoginAt: true,
      preferredContact: true,
      timezone: true,
      contract: see.contract,
      // Groups show to the team as tags; creators never see them
      groupMemberships: {
        select: { group: { select: { id: true, name: true, color: true } } },
        orderBy: { group: { name: "asc" } },
      },
      requests: {
        where: { status: { in: [...ACTIVE_STATUSES, "APPROVED"] } },
        select: {
          id: true,
          title: true,
          status: true,
          dueDate: true,
          submittedAt: true,
          reviewedAt: true,
          fields: true,
          fieldSubmissions: true,
          uploads: {
            where: { uploadStatus: "COMPLETED" },
            select: { fieldId: true, status: true },
          },
        },
      },
    },
  });

  const ids = creators.map((c) => c.id);
  const [overrides, creatorMessages, tickers, toInvoice] = await Promise.all([
    db.creatorReminderOverride.findMany({
      where: { agencyId, creatorId: { in: ids } },
      select: { creatorId: true, isPaused: true, pauseResumeAt: true },
    }),
    // Recent messages creators sent in their staff threads, for unread counts
    db.message.findMany({
      where: {
        creatorId: { in: ids },
        createdAt: { gte: new Date(now.getTime() - 90 * 86_400_000) },
        conversation: { type: "CREATOR", participants: { some: { userId } } },
      },
      select: { creatorId: true, readBy: true },
    }),
    // This week's overdue figure for salaried creators (settled hourly by the cron)
    see.contract
      ? weekFiguresFor(creators.map((c) => ({ id: c.id, timezone: c.timezone, contract: c.contract })), now)
      : Promise.resolve(new Map<string, { percent: number; strikes: number; capped: boolean }>()),
    // Commission still to invoice for commission creators
    see.contract ? toInvoiceFor(ids) : Promise.resolve(new Map<string, Record<string, number>>()),
  ]);

  const unread = new Map<string, number>();
  for (const m of creatorMessages) {
    const readBy = (m.readBy as Array<{ userId?: string } | string>) || [];
    const read = readBy.some((r) => (typeof r === "string" ? r : r?.userId) === userId);
    if (!read && m.creatorId) unread.set(m.creatorId, (unread.get(m.creatorId) ?? 0) + 1);
  }
  const pause = new Map(overrides.map((o) => [o.creatorId, o]));

  return creators.map((c) => {
    const active = c.requests
      .filter((r) => r.status !== "APPROVED")
      .map((r) => ({ id: r.id, title: r.title, due: r.dueDate, fields: requestFields(r, now) }));
    const delivery = deliverySummary(finishedPoints(c.requests));
    const p = pause.get(c.id);
    const paused = !!p?.isPaused && (!p.pauseResumeAt || p.pauseResumeAt > now);
    // The invite as staff see it (the raw token never leaves the server here).
    // Without invite information it reads as accepted, so nothing about it shows.
    const invite = see.invite ? creatorInvite(c, now) : ({ state: "accepted", expiresAt: null } as const);
    const inviteStatus =
      invite.state === "accepted" ? "ACCEPTED" : invite.state === "cancelled" ? "CANCELLED" : invite.state === "expired" ? "EXPIRED" : "PENDING";
    const lastLoginAt = see.activity ? c.lastLoginAt : null;
    const status = creatorStatus({
      archived: c.archivedAt !== null,
      inviteStatus,
      paused,
      pausedUntil: paused ? p?.pauseResumeAt ?? null : null,
      active,
      now,
    });
    const owed = active.reduce(
      (n, r) => n + r.fields.filter((f) => f.state === "waiting" || f.state === "overdue" || f.state === "changes").length,
      0
    );
    return {
      id: c.id,
      name: c.name,
      email: see.email ? c.email : null,
      phone: see.phone ? c.phone : null,
      groups: c.groupMemberships.map((m) => m.group),
      ticker: tickers.get(c.id) ?? null,
      toInvoice: (() => {
        const sums = Object.entries(toInvoice.get(c.id) ?? {}).filter(([, v]) => v > 0);
        return sums.length ? sums.map(([cur, v]) => money(v / 100, cur)).join(" + ") : null;
      })(),
      archived: c.archivedAt !== null,
      inviteStatus,
      invite:
        invite.state === "accepted"
          ? null
          : { state: invite.state, expiresAt: invite.expiresAt ? invite.expiresAt.toISOString() : null },
      meta: [
        see.preferences ? contactLabel(c.preferredContact) : null,
        see.location ? cityOf(c.timezone) : null,
        see.activity ? (lastLoginAt ? `last seen ${ago(lastLoginAt, now)}` : "not signed in yet") : null,
      ]
        .filter(Boolean)
        .join(" · "),
      sentence: creatorSentence(active.length, delivery),
      status,
      unread: unread.get(c.id) ?? 0,
      owed,
      activeCount: active.length,
      lastSeen: lastLoginAt ? lastLoginAt.toISOString() : null,
      onTimeRate: delivery.finished ? delivery.onTime / delivery.finished : null,
      finished: delivery.finished,
      onTime: delivery.onTime,
    };
  });
}

/** The page's finding: who owes work and has been quiet longest, then the on-time record. */
function lede(tiles: CreatorTile[], now: Date, seeActivity: boolean): string {
  const live = tiles.filter((t) => !t.archived);
  if (live.length === 0) return "No creators yet. Invite one to send them requests.";
  const quiet = live
    .filter((t) => t.owed > 0)
    .sort((a, b) => (a.lastSeen ?? "").localeCompare(b.lastSeen ?? ""))[0];
  const fin = live.reduce((n, t) => n + t.finished, 0);
  const on = live.reduce((n, t) => n + t.onTime, 0);
  const first = !quiet
    ? ""
    : seeActivity
      ? `${quiet.name} ${quiet.lastSeen ? `was last seen ${ago(quiet.lastSeen, now)}` : "has not signed in yet"} and still owes ${plural(quiet.owed, "field")}. `
      : `${quiet.name} still owes ${plural(quiet.owed, "field")}. `;
  const record = fin
    ? `Across ${plural(live.length, "creator")}, ${on} of ${plural(fin, "finished request")} came in on time.`
    : `${plural(live.length, "creator")}, nothing finished yet.`;
  return first + record;
}

export default async function CreatorsPage() {
  const access = await getPageAccess();
  if (!access.has("creators.view")) return <NoAccess what="creators" roleName={access.role.name} />;

  const now = new Date();
  let tiles: CreatorTile[] = [];
  let failed = false;
  try {
    tiles = await getCreatorTiles(access, now);
  } catch (error) {
    console.error("CreatorsPage data fetch error:", error);
    failed = true;
  }

  return (
    <div className="space-y-6">
      <PageHead
        title="Creators"
        lede={
          failed
            ? "Creators could not be loaded. Reload the page to try again."
            : lede(tiles, now, access.has("creatorInfo.activity"))
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/creators/groups">
                <Users aria-hidden="true" />
                Groups
              </Link>
            </Button>
            {access.has("creators.import") && (
              <Button asChild variant="outline">
                <Link href="/dashboard/creators/import">
                  <FileUp aria-hidden="true" />
                  Import CSV
                </Link>
              </Button>
            )}
            {access.has("creators.invite") && (
              <Button asChild variant="light">
                <Link href="/dashboard/creators/invite">
                  <Plus aria-hidden="true" />
                  Invite creator
                </Link>
              </Button>
            )}
          </>
        }
      />
      <CreatorsList
        creators={tiles}
        canManageInvites={access.hasAny(["creators.invite", "creators.resetAccess"]) && access.has("creatorInfo.invite")}
        canInvite={access.has("creators.invite")}
        canMessage={access.has("messages.creators")}
        canRequest={access.has("requests.create")}
        seeEmail={access.has("creatorInfo.email")}
        seeActivity={access.has("creatorInfo.activity")}
      />
    </div>
  );
}
