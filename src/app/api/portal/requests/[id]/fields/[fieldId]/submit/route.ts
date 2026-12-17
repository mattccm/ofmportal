import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { validateCreatorSession, CREATOR_HIDDEN_STATUSES } from "@/lib/portal-auth";
import { everyFieldSent, type CreatorFieldDef } from "@/lib/creator-field-states";
import { afterRequestSubmitted } from "@/lib/request-submitted";
import type { Prisma, RequestStatus } from "@prisma/client";

interface FieldSubmission {
  status: "PENDING" | "SUBMITTED" | "APPROVED" | "NEEDS_REVISION";
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  feedback?: string;
}

const SUBMITTABLE_STATUSES: RequestStatus[] = ["PENDING", "IN_PROGRESS", "NEEDS_REVISION"];

/**
 * POST /api/portal/requests/[id]/fields/[fieldId]/submit
 * Creator submits a field for review. Sending the last field submits the
 * whole request, as the Submit button would, so it goes into review and stops
 * counting as late.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; fieldId: string }> }
) {
  try {
    const { id, fieldId } = await params;
    const authResult = await validateCreatorSession(req);
    if (!authResult.success) {
      return authResult.error;
    }
    const creator = authResult.creator;

    // Find the request
    const request = await db.contentRequest.findFirst({
      where: {
        id,
        creatorId: creator.id,
        status: { notIn: CREATOR_HIDDEN_STATUSES },
      },
      include: {
        uploads: {
          where: {
            fieldId,
            uploadStatus: "COMPLETED",
          },
        },
      },
    });

    if (!request) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    // Check request status allows submission
    if (!SUBMITTABLE_STATUSES.includes(request.status)) {
      return NextResponse.json(
        { error: "This request can't take a submission right now. Refresh the page and try again." },
        { status: 400 }
      );
    }

    // Check there are uploads for this field
    if (request.uploads.length === 0) {
      return NextResponse.json(
        { error: "Upload a file to this field before you submit it." },
        { status: 400 }
      );
    }

    // Update field submission status
    const fieldSubmissions = (request.fieldSubmissions as unknown as Record<string, FieldSubmission>) || {};
    const existingSubmission = fieldSubmissions[fieldId];

    // Can only submit if PENDING or NEEDS_REVISION (for resubmission)
    if (existingSubmission?.status === "SUBMITTED") {
      return NextResponse.json(
        { error: "This field is already submitted." },
        { status: 400 }
      );
    }

    if (existingSubmission?.status === "APPROVED") {
      return NextResponse.json(
        { error: "This field is already approved." },
        { status: 400 }
      );
    }

    const now = new Date();
    fieldSubmissions[fieldId] = {
      status: "SUBMITTED",
      submittedAt: now.toISOString(),
    };

    // Was that the last thing to send?
    const uploads = await db.upload.findMany({
      where: { requestId: id, uploadStatus: "COMPLETED" },
      select: { fieldId: true, status: true },
    });
    const allSent = everyFieldSent({
      fields: request.fields as unknown as CreatorFieldDef[],
      fieldSubmissions,
      uploads,
      requestStatus: request.status,
    });

    // Guarded on the status read above, so a concurrent change isn't overwritten
    const updated = await db.contentRequest.updateMany({
      where: { id, creatorId: creator.id, status: request.status },
      data: {
        fieldSubmissions: fieldSubmissions as unknown as Prisma.InputJsonValue,
        ...(allSent
          ? { status: "SUBMITTED", submittedAt: now }
          : // Update request status to IN_PROGRESS if it was PENDING
            { status: request.status === "PENDING" ? "IN_PROGRESS" : request.status }),
      },
    });
    if (updated.count === 0) {
      return NextResponse.json(
        { error: "This request can't take a submission right now. Refresh the page and try again." },
        { status: 409 }
      );
    }

    if (allSent) {
      await afterRequestSubmitted({
        agencyId: request.agencyId,
        requestId: id,
        title: request.title,
        creatorId: creator.id,
        creatorName: creator.name,
        uploadCount: uploads.length,
      });
    }

    return NextResponse.json({
      success: true,
      fieldSubmission: fieldSubmissions[fieldId],
      requestSubmitted: allSent,
    });
  } catch (error) {
    console.error("Error submitting field:", error);
    return NextResponse.json(
      { error: "Failed to submit field" },
      { status: 500 }
    );
  }
}
