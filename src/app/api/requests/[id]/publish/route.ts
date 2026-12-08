import { NextRequest, NextResponse } from "next/server";
import { requireAccess, requestWhere } from "@/lib/access/server";
import { db } from "@/lib/db";
import { publishDraft } from "@/lib/request-publish";

/**
 * POST - Publish a draft request ("Publish request", or "Send now" on a
 * scheduled one).
 *
 * Moves DRAFT -> PENDING and runs the same side effects as creating a
 * non-draft request (src/lib/request-publish.ts). A scheduled request keeps
 * its "let them know" choice.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requireAccess("requests.create");
    if (gate.error) return gate.error;
    const { access, session } = gate;

    const { id } = await params;

    const existing = await db.contentRequest.findFirst({
      where: { AND: [requestWhere(access), { id }] },
      select: { id: true, notifyOnSend: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    const sent = await publishDraft({
      id,
      agencyId: session.user.agencyId,
      agencyName: session.user.agencyName,
      userId: session.user.id,
      notify: existing.notifyOnSend,
    });

    if (!sent) {
      return NextResponse.json(
        { error: "Only draft requests can be published" },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, status: "PENDING", emailSent: sent.emailSent });
  } catch (error) {
    console.error("Error publishing request:", error);
    return NextResponse.json(
      { error: "Failed to publish request" },
      { status: 500 }
    );
  }
}
