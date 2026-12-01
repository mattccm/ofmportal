import { NextRequest, NextResponse, after } from "next/server";
import { requireAccess, creatorWhere } from "@/lib/access/server";
import { db } from "@/lib/db";
import { z } from "zod";
import { sendContentRequestEmail } from "@/lib/email";
import { sendContentRequestSms } from "@/lib/sms";
import { deliver, requestMessagingFor } from "@/lib/messaging-server";
import { scheduleRemindersForRequest } from "@/lib/auto-reminder-scheduler";
import { dueLong, parseDueInput } from "@/lib/due";
import { staffTimeZone } from "@/lib/due-server";
import { nameTheySee } from "@/lib/creator-name";

// Template fields may be stored as a JSON string; always return an array
function parseTemplateFields(raw: unknown): unknown[] {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? raw : [];
}

// Schema for individual request in batch
const batchRequestItemSchema = z.object({
  creatorId: z.string().min(1, "Creator ID is required"),
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  dueDate: z.string().optional(),
  urgency: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  requirements: z
    .object({
      quantity: z.string().optional(),
      format: z.string().optional(),
      resolution: z.string().optional(),
      notes: z.string().optional(),
    })
    .optional(),
  fields: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        value: z.string(),
        type: z.string(),
        required: z.boolean(),
      }).passthrough()
    )
    .optional(),
});

// Schema for batch creation request
const batchCreateSchema = z.object({
  templateId: z.string().optional().nullable(),
  requests: z.array(batchRequestItemSchema).min(1, "At least one request is required"),
  sendNotifications: z.boolean().default(true),
});

// Batch size limits for graceful handling
const MAX_BATCH_SIZE = 100;
const NOTIFICATION_BATCH_SIZE = 10;

export async function POST(req: NextRequest) {
  try {
    const gate = await requireAccess("requests.create");
    if (gate.error) return gate.error;
    const { access, session } = gate;

    const body = await req.json();
    const validatedData = batchCreateSchema.parse(body);

    // Check batch size limit
    if (validatedData.requests.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        {
          error: `Batch size exceeds maximum of ${MAX_BATCH_SIZE} requests. Please split into smaller batches.`,
        },
        { status: 400 }
      );
    }

    // Collect all unique creator IDs
    const creatorIds = [...new Set(validatedData.requests.map((r) => r.creatorId))];

    // Verify all creators belong to this agency
    const creators = await db.creator.findMany({
      where: { AND: [creatorWhere(access), { id: { in: creatorIds } }] },
    });

    const creatorMap = new Map(creators.map((c) => [c.id, c]));

    // Validate all creator IDs exist
    const invalidCreatorIds = creatorIds.filter((id) => !creatorMap.has(id));
    if (invalidCreatorIds.length > 0) {
      return NextResponse.json(
        {
          error: `Some creators not found: ${invalidCreatorIds.join(", ")}`,
        },
        { status: 404 }
      );
    }

    // Get template if specified
    let template = null;
    if (validatedData.templateId) {
      template = await db.requestTemplate.findFirst({
        where: {
          id: validatedData.templateId,
          agencyId: session.user.agencyId,
        },
      });

      if (!template) {
        return NextResponse.json(
          { error: "Template not found" },
          { status: 404 }
        );
      }
    }

    // Track results
    const results: {
      created: number;
      failed: number;
      errors: string[];
      requestIds: string[];
    } = {
      created: 0,
      failed: 0,
      errors: [],
      requestIds: [],
    };

    // Process requests in transaction for atomicity. Any failure rolls back the
    // whole batch (Postgres aborts the transaction on the first failed statement).
    const pickerTz = await staffTimeZone(session.user.id);
    // Each request keeps a snapshot of the template's messaging plan
    const messaging = await requestMessagingFor(validatedData.templateId);
    const createdRequests = await db.$transaction(async (tx) => {
      const requests = [];

      for (const requestData of validatedData.requests) {
        const creator = creatorMap.get(requestData.creatorId)!;
        // Same day for everyone; each creator's own end of that day
        const due = parseDueInput(requestData.dueDate, creator.timezone, pickerTz);

        // Create the content request
        const contentRequest = await tx.contentRequest.create({
          data: {
            agencyId: session.user.agencyId,
            creatorId: requestData.creatorId,
            templateId: validatedData.templateId || null,
            title: requestData.title,
            description: requestData.description || null,
            dueOn: due?.dueOn ?? null,
            dueDate: due?.dueDate ?? null,
            urgency: requestData.urgency,
            messaging,
            // Template-level richContent is stored in requirements._richContent
            requirements: JSON.parse(JSON.stringify({
              ...(requestData.requirements || {}),
              ...(template?.richContent ? { _richContent: template.richContent } : {}),
            })),
            fields: JSON.parse(JSON.stringify(requestData.fields || (template ? parseTemplateFields(template.fields) : []))),
            status: "PENDING",
          },
          include: {
            creator: true,
          },
        });

        requests.push(contentRequest);

        // Log activity
        await tx.activityLog.create({
          data: {
            userId: session.user.id,
            action: "request.created.batch",
            entityType: "ContentRequest",
            entityId: contentRequest.id,
            metadata: {
              title: requestData.title,
              creatorName: creator.name,
              batchCreation: true,
            },
          },
        });
      }

      return requests;
    }, { maxWait: 10000, timeout: 30000 });

    results.created = createdRequests.length;
    results.requestIds = createdRequests.map((r) => r.id);

    // Schedule auto-reminders for requests with a due date
    for (const request of createdRequests) {
      if (!request.dueDate) continue;
      try {
        await scheduleRemindersForRequest(request.id);
      } catch (error) {
        console.error(`Failed to schedule auto-reminders for ${request.id}:`, error);
      }
    }

    // Send notifications in batches after the response; after() keeps the
    // serverless function alive until they finish
    if (validatedData.sendNotifications && createdRequests.length > 0) {
      const agencyName = session.user.agencyName || "Agency";
      after(() =>
        sendBatchNotifications(
          createdRequests,
          agencyName,
          NOTIFICATION_BATCH_SIZE
        ).catch((error) => {
          console.error("Failed to send some notifications:", error);
        })
      );
    }

    return NextResponse.json(
      {
        success: results.failed === 0,
        created: results.created,
        failed: results.failed,
        errors: results.errors,
        requestIds: results.requestIds,
      },
      { status: results.created > 0 ? 201 : 400 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    console.error("Error creating batch requests:", error);
    return NextResponse.json(
      { error: "Failed to create batch requests" },
      { status: 500 }
    );
  }
}

// Helper function to send notifications in batches
async function sendBatchNotifications(
  requests: Array<{
    id: string;
    agencyId: string;
    messaging: unknown;
    title: string;
    dueOn: Date | null;
    dueDate: Date | null;
    creator: {
      id: string;
      name: string;
      portalName: string | null;
      email: string;
      phone: string | null;
      preferredContact: string;
    };
  }>,
  agencyName: string,
  batchSize: number
) {
  const batches = [];
  for (let i = 0; i < requests.length; i += batchSize) {
    batches.push(requests.slice(i, i + batchSize));
  }

  for (const batch of batches) {
    await Promise.allSettled(
      batch.map(async (request) => {
        const portalLink = `${process.env.APP_URL}/creator/requests/${request.id}`;
        const dueDate = dueLong(request, "No specific due date");

        // Email and/or text, as the request's messaging plan says
        await deliver(
          "request.new",
          { agencyId: request.agencyId, creator: request.creator, request },
          {
            email: () =>
              sendContentRequestEmail({
                to: request.creator.email,
                creatorName: nameTheySee(request.creator),
                agencyName,
                requestTitle: request.title,
                dueDate,
                portalLink,
              }),
            sms: (to) =>
              sendContentRequestSms({
                to,
                creatorName: nameTheySee(request.creator),
                requestTitle: request.title,
                portalLink,
              }),
          }
        );
      })
    );

    // Small delay between batches to avoid rate limiting
    if (batches.indexOf(batch) < batches.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

// GET endpoint to check batch creation status (for future async implementation)
export async function GET(req: NextRequest) {
  try {
    const gate = await requireAccess("requests.view");
    if (gate.error) return gate.error;
    
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");

    if (!batchId) {
      return NextResponse.json(
        { error: "Batch ID is required" },
        { status: 400 }
      );
    }

    // For now, return a placeholder - can be extended for async batch tracking
    return NextResponse.json({
      batchId,
      status: "completed",
      message: "Batch request creation is synchronous in the current implementation",
    });
  } catch (error) {
    console.error("Error checking batch status:", error);
    return NextResponse.json(
      { error: "Failed to check batch status" },
      { status: 500 }
    );
  }
}
