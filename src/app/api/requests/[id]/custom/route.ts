import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requestWhere, requireAccess } from "@/lib/access/server";
import { customPayFor } from "@/lib/customs-server";

/**
 * A request's custom pay under its creator's custom-request clause
 * (creatorInfo.contract): { custom: null } when it isn't one of their
 * customs. The price is set with PUT /api/creators/[id]/customs/[requestId].
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creatorInfo.contract");
    if (gate.error) return gate.error;
    const { id } = await params;
    const request = await db.contentRequest.findFirst({
      where: { AND: [requestWhere(gate.access), { id }] },
      select: { id: true, creatorId: true },
    });
    if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    const custom = await customPayFor(id);
    return NextResponse.json({ custom, creatorId: request.creatorId });
  } catch (error) {
    console.error("Error loading a custom's pay:", error);
    return NextResponse.json({ custom: null });
  }
}
