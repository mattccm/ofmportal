import { LANGS } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";
import { optionalPhone } from "@/lib/phone";
import { sendCreatorInviteEmail } from "@/lib/email";
import { sendCreatorInviteSms } from "@/lib/sms";
import { deliver } from "@/lib/messaging-server";
import {
  parsePaginationParams,
  createPaginatedResponse,
} from "@/lib/pagination";
import { invalidateCache } from "@/lib/cache";
import { creatorInviteLink, inviteExpiry, newInviteToken } from "@/lib/invites";
import { canSeeCreator, creatorWhere, redactCreator, requireAccess, staffWhere } from "@/lib/access/server";
import type { Prisma } from "@prisma/client";
import { CREATOR_PICKER_KEYS } from "./creator-access";
import { assignCreator } from "@/lib/assignments";
import { cleanPortalName, nameTheySee } from "@/lib/creator-name";

const createCreatorSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  // The name the creator sees (src/lib/creator-name.ts); empty = the same as name
  portalName: z.string().max(100).optional(),
  email: z.string().email("Invalid email address"),
  phone: optionalPhone,
  preferredContact: z.enum(["EMAIL", "SMS", "BOTH"]).default("EMAIL"),
  // Their invite, portal, emails and texts (src/lib/i18n); unset = not chosen yet
  language: z.enum(LANGS).optional().nullable(),
  notes: z.string().optional(),
  // false: make the invite link only (staff share it themselves), no email
  sendInvite: z.boolean().default(true),
  // Put the new creator in this group. Required when the role sees only
  // creators in chosen groups, so the person can still see who they added.
  groupId: z.string().optional(),
  // Teammates who look after them (creators.assign; others are ignored)
  teammateIds: z.array(z.string().max(100)).max(100).optional(),
});

// Optimized select for list view (reduced payload)
const creatorListSelect = {
  id: true,
  name: true,
  portalName: true,
  email: true,
  phone: true,
  avatar: true,
  inviteStatus: true,
  lastLoginAt: true,
  createdAt: true,
  _count: {
    select: {
      requests: true,
      uploads: true,
    },
  },
} as const;

export async function GET(req: NextRequest) {
  try {
    // Creator pickers across the app use this list too, so any key that
    // involves choosing creators is enough; scope + redaction still apply.
    const gate = await requireAccess(CREATOR_PICKER_KEYS);
    if (gate.error) return gate.error;
    const { access } = gate;

    const { searchParams } = new URL(req.url);
    const pagination = parsePaginationParams(searchParams);

    // Optional filters
    const search = searchParams.get("search")?.toLowerCase();
    const status = searchParams.get("status");
    const sortBy = searchParams.get("sortBy") || "createdAt";
    const sortOrder = searchParams.get("sortOrder") || "desc";

    // Build where clause
    const where: Prisma.CreatorWhereInput = { ...creatorWhere(access) };

    if (search) {
      // Matching on a hidden field would reveal it, so only search what they can see
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        ...(access.has("creatorInfo.email")
          ? [{ email: { contains: search, mode: "insensitive" as const } }]
          : []),
      ];
    }

    if (status && status !== "all" && access.has("creatorInfo.invite")) {
      where.inviteStatus = status as Prisma.CreatorWhereInput["inviteStatus"];
    }

    // Build orderBy (sorting by last sign-in would reveal it)
    const validSortFields = access.has("creatorInfo.activity")
      ? ["createdAt", "name", "lastLoginAt"]
      : ["createdAt", "name"];
    const orderByField = validSortFields.includes(sortBy) ? sortBy : "createdAt";
    const orderBy = { [orderByField]: sortOrder === "asc" ? "asc" : "desc" };

    // Execute count and find in parallel for better performance
    const [total, creators] = await Promise.all([
      db.creator.count({ where }),
      db.creator.findMany({
        where,
        orderBy,
        skip: pagination.offset,
        take: pagination.limit,
        select: creatorListSelect,
      }),
    ]);

    // Transform response to match expected format
    const transformedCreators = creators.map((creator) => ({
      ...creator,
      // Add active requests count for backward compatibility
      requests: Array((creator as { _count: { requests: number } })._count.requests).fill({ id: "placeholder" }),
    }));

    return NextResponse.json(
      createPaginatedResponse(redactCreator(access, transformedCreators), total, pagination)
    );
  } catch (error) {
    console.error("Error fetching creators:", error);
    return NextResponse.json(
      { error: "Failed to fetch creators" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const gate = await requireAccess("creators.invite");
    if (gate.error) return gate.error;
    const { session, access } = gate;

    const body = await req.json();
    const validatedData = createCreatorSchema.parse(body);
    // Details this role can't see can't be set either
    if (!access.has("creatorInfo.phone")) validatedData.phone = undefined;
    if (!access.has("creatorInfo.notes")) validatedData.notes = undefined;
    if (!access.has("creatorInfo.preferences")) validatedData.preferredContact = "EMAIL";

    // A role that sees only creators in chosen groups puts the new creator
    // in one of those groups; anyone else may choose a group too
    const scope = access.creatorScope;
    let groupId: string | null = null;
    if (validatedData.groupId) {
      const group = await db.creatorGroup.findFirst({
        where: { id: validatedData.groupId, agencyId: access.agencyId },
        select: { id: true },
      });
      if (!group || (scope.type === "groups" && !scope.groupIds.includes(group.id))) {
        return NextResponse.json({ error: "Choose one of your groups for this creator" }, { status: 400 });
      }
      groupId = group.id;
    } else if (scope.type === "groups") {
      return NextResponse.json({ error: "Choose one of your groups for this creator" }, { status: 400 });
    }

    // Check if creator already exists in this agency
    const existingCreator = await db.creator.findUnique({
      where: {
        agencyId_email: {
          agencyId: session.user.agencyId,
          email: validatedData.email.toLowerCase(),
        },
      },
      select: { id: true },
    });

    if (existingCreator) {
      // Say so only when the person can see that creator; otherwise a generic
      // refusal, so the portal doesn't reveal who else the agency works with
      const visible = await canSeeCreator(access, existingCreator.id);
      return NextResponse.json(
        {
          error: visible
            ? "A creator with this email already exists in your agency"
            : "Couldn't add this creator. Ask an admin to add them for you.",
        },
        { status: 400 }
      );
    }

    // Invite link token (a bearer secret: never logged)
    const inviteToken = newInviteToken();
    const issuedAt = new Date();

    // Create creator
    const creator = await db.creator.create({
      data: {
        agencyId: session.user.agencyId,
        name: validatedData.name,
        // Only someone who can see the name they see can set it
        portalName: access.has("creatorInfo.portalName") ? cleanPortalName(validatedData.portalName, validatedData.name) : null,
        email: validatedData.email.toLowerCase(),
        phone: validatedData.phone || null,
        preferredContact: validatedData.preferredContact,
        // Set before the invite goes, so the invite is in their language
        language: access.has("creatorInfo.preferences") ? (validatedData.language ?? null) : null,
        notes: validatedData.notes || null,
        inviteToken,
        inviteStatus: "PENDING",
        // When the link was issued: it works for 7 days from here
        inviteSentAt: issuedAt,
        ...(groupId ? { groupMemberships: { create: { groupId } } } : {}),
      },
    });
    // A role that sees only chosen creators won't see this one until an admin adds it
    // A role that sees its assigned creators gets this one assigned, so it shows
    // for whoever added it; one that sees chosen creators waits for an admin
    if (access.creatorScopeSource === "assigned") await assignCreator(session.user.id, creator.id);
    // Teammates picked on the form: only people this role can see, and only with creators.assign
    if (validatedData.teammateIds?.length && access.has("creators.assign")) {
      const allowed = await db.user.findMany({
        where: { AND: [staffWhere(access), { id: { in: validatedData.teammateIds } }] },
        select: { id: true },
      });
      for (const u of allowed) await assignCreator(u.id, creator.id);
    }
    const visibleToYou = access.creatorScopeSource === "assigned" || scope.type !== "creators";

    const inviteLink = creatorInviteLink(inviteToken);

    // Send the invitation (unless staff chose to share the link themselves):
    // email, and a text when Reminders > Texts has the portal invite on
    let emailed = false;
    let texted = false;
    if (validatedData.sendInvite) {
      const sent = await deliver(
        "creator.invite",
        { agencyId: session.user.agencyId, creator },
        {
          email: () =>
            sendCreatorInviteEmail({
              to: creator.email,
              creatorName: nameTheySee(creator),
              agencyName: session.user.agencyName,
              inviteLink,
              agencyId: session.user.agencyId,
            }),
          sms: (to) => sendCreatorInviteSms({ to, creatorName: nameTheySee(creator), inviteLink }),
        }
      );
      emailed = sent.email;
      texted = sent.sms;
    }

    // Log activity
    await db.activityLog.create({
      data: {
        userId: session.user.id,
        action: "creator.invited",
        entityType: "Creator",
        entityId: creator.id,
        metadata: {
          creatorName: creator.name,
          creatorEmail: creator.email,
          delivery: validatedData.sendInvite ? "email" : "link",
          emailed,
          texted,
        },
      },
    });

    // Invalidate creator list cache
    invalidateCache.creator(creator.id, session.user.agencyId);

    // Never echo the stored token fields back beside the link
    const { inviteToken: _t, portalPassword: _p, sessionToken: _s, ...safeCreator } = creator;
    void _t;
    void _p;
    void _s;

    return NextResponse.json(
      {
        // The link itself is theirs to share (creators.invite)
        creator: redactCreator(access, safeCreator),
        inviteLink,
        inviteExpiresAt: inviteExpiry(issuedAt).toISOString(),
        emailed,
        texted,
        visibleToYou,
        message: "Creator invited successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    console.error("Error creating creator:", error);
    return NextResponse.json(
      { error: "Failed to invite creator" },
      { status: 500 }
    );
  }
}
