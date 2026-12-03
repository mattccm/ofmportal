import { NextRequest, NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/api";
import { db } from "@/lib/db";
import { z } from "zod";
import { optionalPhone } from "@/lib/phone";
import type { Prisma } from "@prisma/client";
import { validateCreatorSession } from "@/lib/portal-auth";
import { cleanBrowserTimeZone } from "@/lib/due";
import { reanchorCreatorDueDates } from "@/lib/due-server";
import { cleanPortalName, nameTheySee } from "@/lib/creator-name";
import { LANGS } from "@/lib/i18n";

const updateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  phone: optionalPhone,
  timezone: z.string().optional(),
  // Their portal, emails and texts (src/lib/i18n)
  language: z.enum(LANGS).optional(),
  avatar: z.string().optional(),
  bio: z.string().optional(),
  emailNotifications: z.boolean().optional(),
  smsNotifications: z.boolean().optional(),
  // Set true when the creator finishes (or skips) first-time onboarding.
  onboardingCompleted: z.boolean().optional(),
});

// GET - Get creator profile
export async function GET(req: NextRequest) {
  try {
    const authResult = await validateCreatorSession(req);
    if (!authResult.success) {
      return authResult.error;
    }

    const creator = await db.creator.findUnique({
      where: { id: authResult.creator.id },
      select: {
        id: true,
        name: true,
        portalName: true,
        email: true,
        phone: true,
        avatar: true,
        timezone: true,
        language: true,
        preferredContact: true,
        contentPreferences: true,
        lastLoginAt: true,
        createdAt: true,
        onboardingCompletedAt: true,
      },
    });

    if (!creator) {
      return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    }

    // Surface notification prefs (stored in contentPreferences JSON) as booleans.
    // contentPreferences itself never goes to the creator: it also holds the
    // team's private notes about them. Nor does the team's name for them: name
    // is the name they see.
    const { contentPreferences, portalName: _portalName, ...profile } = creator;
    const prefs = (contentPreferences as Record<string, unknown>) || {};
    const notifications =
      (prefs.notifications as Record<string, unknown>) || {};

    return NextResponse.json({
      ...profile,
      name: nameTheySee(creator),
      emailNotifications: notifications.email !== false,
      smsNotifications: notifications.sms === true,
      onboardingCompleted: !!creator.onboardingCompletedAt,
    });
  } catch (error) {
    console.error("Error fetching creator profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

// PUT - Update creator profile
export async function PUT(req: NextRequest) {
  try {
    const authResult = await validateCreatorSession(req);
    if (!authResult.success) {
      return authResult.error;
    }

    const bodyResult = await parseJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;
    const updates = updateProfileSchema.parse(body);
    if (updates.timezone !== undefined && !cleanBrowserTimeZone(updates.timezone)) {
      return NextResponse.json({ error: "Choose a time zone from the list" }, { status: 400 });
    }
    const before = updates.timezone
      ? await db.creator.findUnique({ where: { id: authResult.creator.id }, select: { timezone: true } })
      : null;

    // Notification preferences are stored in the contentPreferences JSON field
    // (consistent with the communication-preferences API). Merge with existing.
    let contentPreferencesUpdate: Prisma.InputJsonValue | undefined;
    if (
      updates.emailNotifications !== undefined ||
      updates.smsNotifications !== undefined
    ) {
      const existing = await db.creator.findUnique({
        where: { id: authResult.creator.id },
        select: { contentPreferences: true },
      });
      const prefs =
        (existing?.contentPreferences as Record<string, unknown>) || {};
      const currentNotifications =
        (prefs.notifications as Record<string, unknown>) || {};

      contentPreferencesUpdate = {
        ...prefs,
        notifications: {
          ...currentNotifications,
          ...(updates.emailNotifications !== undefined && {
            email: updates.emailNotifications,
          }),
          ...(updates.smsNotifications !== undefined && {
            sms: updates.smsNotifications,
          }),
        },
      } as Prisma.InputJsonValue;
    }

    // Their name: when the team calls them something else (a portal name is
    // set), the creator edits the name they see, never the team's name for them
    const nameUpdate = updates.name
      ? authResult.creator.portalName
        ? { portalName: cleanPortalName(updates.name, authResult.creator.name) }
        : { name: updates.name }
      : {};

    // Update creator profile
    const updated = await db.creator.update({
      where: { id: authResult.creator.id },
      data: {
        ...nameUpdate,
        ...(updates.phone !== undefined && { phone: updates.phone }),
        ...(updates.timezone && { timezone: updates.timezone }),
        ...(updates.language && { language: updates.language }),
        ...(updates.avatar !== undefined && { avatar: updates.avatar }),
        ...(contentPreferencesUpdate !== undefined && {
          contentPreferences: contentPreferencesUpdate,
        }),
        // Mark onboarding complete the first time the creator finishes/skips it.
        ...(updates.onboardingCompleted === true && {
          onboardingCompletedAt: new Date(),
        }),
      },
      select: {
        id: true,
        name: true,
        portalName: true,
        email: true,
        phone: true,
        avatar: true,
        timezone: true,
        language: true,
        preferredContact: true,
      },
    });

    // A new time zone keeps each open request's due day, ending at 23:59 there
    if (before && updates.timezone && updates.timezone !== before.timezone) {
      await reanchorCreatorDueDates(authResult.creator.id, updates.timezone, before.timezone);
    }

    const { portalName: _portalName, ...updatedCreator } = updated;
    return NextResponse.json({ ...updatedCreator, name: nameTheySee(updated) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    console.error("Error updating creator profile:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
