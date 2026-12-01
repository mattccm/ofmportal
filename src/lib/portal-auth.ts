import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { RequestStatus } from "@prisma/client";
import { randomBytes } from "crypto";
import { nameTheySee } from "@/lib/creator-name";

// Session configuration
const SESSION_DURATION_DAYS = 30;
const SESSION_DURATION_MS = SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000;

/**
 * Creates a new creator portal session token and its expiry. Shared by
 * POST /api/portal/login and the invite setup route, so both issue the same
 * kind of session.
 */
export function createCreatorSessionToken(): { token: string; expiresAt: Date } {
  return {
    token: randomBytes(32).toString("hex"),
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
  };
}

/**
 * Request statuses that are finished from the creator's side: nothing more to
 * do, so the portal stops showing them (a direct link shows a "finished" page).
 */
export const CREATOR_FINISHED_STATUSES: RequestStatus[] = ["APPROVED", "CANCELLED", "ARCHIVED"];

/**
 * Request statuses a creator must never see or act on.
 * Drafts are staff-only until sent; approved, cancelled and archived requests
 * are finished and drop out of the creator portal.
 */
export const CREATOR_HIDDEN_STATUSES: RequestStatus[] = ["DRAFT", ...CREATOR_FINISHED_STATUSES];

/**
 * How a staff member is named to a creator: their first name only ("Sam").
 * Never the full name or email.
 */
export function staffFirstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first || "Your team";
}

/** Creator comments are stored through hidden `.internal` pseudo-users */
export function isCreatorPseudoEmail(email: string | null | undefined): boolean {
  return !!email && email.endsWith(".internal");
}

export interface AuthenticatedCreator {
  id: string;
  agencyId: string;
  /** The team's name for them: staff-side effects only (logs, webhooks, team notifications) */
  name: string;
  /** What the creator sees and is called by (null = same as name) */
  portalName: string | null;
  /** nameTheySee(): anything that goes back to the creator uses this */
  displayName: string;
  email: string;
  avatar?: string | null;
}

export type AuthResult =
  | {
      success: true;
      creator: AuthenticatedCreator;
    }
  | {
      success: false;
      error: NextResponse;
    };

/**
 * Validates a creator session token from the request headers.
 * Also extends the session on each successful validation (sliding expiry).
 * Sessions expire after 30 days of inactivity.
 */
export async function validateCreatorSession(
  request: NextRequest,
  options: { extendSession?: boolean } = { extendSession: true }
): Promise<AuthResult> {
  const sessionToken = request.headers.get("x-creator-token");

  if (!sessionToken) {
    return {
      success: false,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const creator = await db.creator.findFirst({
    where: {
      sessionToken: sessionToken,
      inviteStatus: "ACCEPTED",
      archivedAt: null,
      sessionExpiry: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
      agencyId: true,
      name: true,
      portalName: true,
      email: true,
      avatar: true,
    },
  });

  if (!creator) {
    return {
      success: false,
      error: NextResponse.json(
        { error: "Invalid or expired session" },
        { status: 401 }
      ),
    };
  }

  // Extend session on activity (sliding expiry window)
  // This runs in the background and doesn't block the response
  if (options.extendSession) {
    extendCreatorSession(creator.id).catch((err) => {
      console.error("Failed to extend session:", err);
    });
  }

  return {
    success: true,
    creator: { ...creator, displayName: nameTheySee(creator) },
  };
}

/**
 * Invalidates a creator's session (logout).
 */
export async function invalidateCreatorSession(creatorId: string): Promise<void> {
  await db.creator.update({
    where: { id: creatorId },
    data: {
      sessionToken: null,
      sessionExpiry: null,
    },
  });
}

/**
 * Extends a creator's session expiry by 30 days from now.
 * Called automatically on each authenticated API request (sliding window).
 * This keeps users logged in as long as they're active.
 */
export async function extendCreatorSession(creatorId: string): Promise<void> {
  const newExpiry = new Date(Date.now() + SESSION_DURATION_MS);
  await db.creator.update({
    where: { id: creatorId },
    data: {
      sessionExpiry: newExpiry,
    },
  });
}
