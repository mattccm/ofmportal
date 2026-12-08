import { NextRequest, NextResponse, after } from "next/server";
import { requireAccess, requestWhere, creatorWhere, redactCreatorsIn } from "@/lib/access/server";
import { isCustomRequest, readContract } from "@/lib/accountability";
import { db } from "@/lib/db";
import { z } from "zod";
import { sendContentRequestEmail } from "@/lib/email";
import { sendContentRequestSms } from "@/lib/sms";
import { deliver, requestMessagingFor } from "@/lib/messaging-server";
import { messagingPlanSchema } from "@/lib/messaging";
import {
  parsePaginationParams,
  createPaginatedResponse,
} from "@/lib/pagination";
import { invalidateCache } from "@/lib/cache";
import {
  scheduleRemindersForRequest,
  formatReminderSchedule,
} from "@/lib/auto-reminder-scheduler";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { parseDueInput, dayKeyOf, formatDueLong } from "@/lib/due";
import { staffTimeZone } from "@/lib/due-server";
import { nameTheySee } from "@/lib/creator-name";
import { sendTimeProblem } from "@/lib/request-schedule";

const createRequestSchema = z.object({
  creatorId: z.string().min(1, "Creator is required"),
  // This request's own messaging plan (reminders.edit); omitted = the template's plan
  messaging: messagingPlanSchema.nullable().optional(),
  templateId: z.string().optional(),
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  dueDate: z.string().optional(),
  urgency: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  // Template-level rich content (examples, videos, links)
  richContent: z.object({
    description: z.string().optional(),
    exampleText: z.string().optional(),
    exampleImages: z.array(z.object({
      url: z.string(),
      caption: z.string().optional(),
    })).optional(),
    exampleVideoUrl: z.string().optional(),
    referenceLinks: z.array(z.object({
      label: z.string(),
      url: z.string(),
    })).optional(),
  }).optional(),
  requirements: z.object({
    quantity: z.string().optional(),
    format: z.string().optional(),
    resolution: z.string().optional(),
    notes: z.string().optional(),
  }).optional(),
  fields: z.array(z.object({
    id: z.string(),
    label: z.string(),
    value: z.string(),
    type: z.string(),
    required: z.boolean(),
    helpText: z.string().optional(),
    // File field specific options
    acceptedFileTypes: z.array(z.string()).optional(),
    maxFileSize: z.number().optional(),
    maxFiles: z.number().optional(),
    minFiles: z.number().optional(),
    // Rich content for examples/references
    richContent: z.object({
      description: z.string().optional(),
      exampleText: z.string().optional(),
      exampleImages: z.array(z.object({
        url: z.string(),
        caption: z.string().optional(),
      })).optional(),
      exampleVideoUrl: z.string().optional(),
      referenceLinks: z.array(z.object({
        label: z.string(),
        url: z.string(),
      })).optional(),
    }).optional(),
  })).optional(),
  sendNotification: z.boolean().default(true),
  saveAsDraft: z.boolean().default(false),
  // Send it later: saved as a draft that the scheduled-requests cron sends at this moment
  sendAt: z.string().datetime({ offset: true, message: "Pick a day and time to send it." }).optional(),
  // A custom request's sale price (the creator's custom-request clause; creators.contract)
  salePrice: z.number().positive().max(10_000_000).optional(),
  saleCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
});

// Optimized select for list view (reduced payload)
const requestListSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  urgency: true,
  dueDate: true,
  sendAt: true,
  createdAt: true,
  viewedByCreator: true,
  creator: {
    select: { id: true, name: true, email: true },
  },
  template: {
    select: { id: true, name: true },
  },
  _count: {
    select: { uploads: true, comments: true },
  },
};

export async function GET(req: NextRequest) {
  try {
    const gate = await requireAccess("requests.view");
    if (gate.error) return gate.error;
    const { access } = gate;

    const { searchParams } = new URL(req.url);
    const pagination = parsePaginationParams(searchParams);

    // Optional filters
    const status = searchParams.get("status");
    const creatorId = searchParams.get("creatorId");
    const urgency = searchParams.get("urgency");
    const search = searchParams.get("search")?.toLowerCase();
    const sortBy = searchParams.get("sortBy") || "createdAt";
    const sortOrder = searchParams.get("sortOrder") || "desc";

    // Build where clause
    const where: Record<string, unknown> = { ...requestWhere(access) };

    if (status && status !== "all") {
      // Support multiple statuses separated by comma
      const statuses = status.split(",");
      where.status = statuses.length > 1 ? { in: statuses } : statuses[0];
    }

    if (creatorId && creatorId !== "all") {
      where.creatorId = creatorId;
    }

    if (urgency && urgency !== "all") {
      where.urgency = urgency;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { creator: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    // Build orderBy with priority-aware sorting
    let orderBy: Record<string, string> | Record<string, string>[] = { createdAt: "desc" };

    if (sortBy === "priority") {
      // Sort by urgency (URGENT first) then by due date
      orderBy = [
        {
          urgency: "desc", // URGENT > HIGH > NORMAL > LOW (alphabetically reversed)
        },
        { dueDate: "asc" }, // Closest due dates first
        { createdAt: "desc" },
      ];
    } else if (sortBy === "dueDate") {
      orderBy = [{ dueDate: sortOrder === "asc" ? "asc" : "desc" }, { createdAt: "desc" }];
    } else {
      const validSortFields = ["createdAt", "title", "status"];
      const orderByField = validSortFields.includes(sortBy) ? sortBy : "createdAt";
      orderBy = { [orderByField]: sortOrder === "asc" ? "asc" : "desc" };
    }

    // Execute count and find in parallel for better performance
    const [total, requests] = await Promise.all([
      db.contentRequest.count({ where }),
      db.contentRequest.findMany({
        where,
        orderBy,
        skip: pagination.offset,
        take: pagination.limit,
        select: requestListSelect,
      }),
    ]);

    // A request "needs review" when it has at least one completed upload still
    // awaiting an approval decision. One groupBy over just this page's requests
    // keeps the per-request pending count efficient (no N+1).
    const pageRequestIds = requests.map((r) => r.id);
    const pendingReviewGroups = pageRequestIds.length
      ? await db.upload.groupBy({
          by: ["requestId"],
          where: {
            requestId: { in: pageRequestIds },
            status: "PENDING",
            uploadStatus: "COMPLETED",
          },
          _count: { _all: true },
        })
      : [];
    const pendingReviewByRequest = new Map(
      pendingReviewGroups.map((g) => [g.requestId, g._count._all])
    );

    const requestsWithReview = requests.map((r) => ({
      ...r,
      pendingReviewCount: pendingReviewByRequest.get(r.id) ?? 0,
    }));

    return NextResponse.json(
      redactCreatorsIn(access, createPaginatedResponse(requestsWithReview, total, pagination))
    );
  } catch (error) {
    console.error("Error fetching requests:", error);
    return NextResponse.json(
      { error: "Failed to fetch requests" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const gate = await requireAccess("requests.create");
    if (gate.error) return gate.error;
    const { access, session } = gate;

    const body = await req.json();
    const validatedData = createRequestSchema.parse(body);
    // A scheduled request waits as a draft until its time: no email, webhook or reminders yet
    const sendAt = validatedData.sendAt ? new Date(validatedData.sendAt) : null;
    if (sendAt) validatedData.saveAsDraft = true;

    // Verify creator belongs to this agency
    const creator = await db.creator.findFirst({
      where: { AND: [creatorWhere(access), { id: validatedData.creatorId }] },
    });

    if (!creator) {
      return NextResponse.json(
        { error: "Creator not found" },
        { status: 404 }
      );
    }

    // Create the request
    // Store template-level richContent in requirements._richContent
    const requirements = {
      ...(validatedData.requirements || {}),
      ...(validatedData.richContent ? { _richContent: validatedData.richContent } : {}),
    };

    // A plan set in the composer needs reminders.edit; otherwise the template's plan is copied
    if (validatedData.messaging !== undefined && !access.has("reminders.edit")) {
      return NextResponse.json({ error: "You don't have permission to change this request's reminders" }, { status: 403 });
    }
    const messaging = await requestMessagingFor(validatedData.templateId, validatedData.messaging);

    // The picked day, due at the end of that day in the creator's timezone
    const due = parseDueInput(validatedData.dueDate, creator.timezone, await staffTimeZone(session.user.id));

    if (sendAt) {
      const problem = sendTimeProblem(sendAt, due?.dueDate ?? null);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    const contentRequest = await db.contentRequest.create({
      data: {
        agencyId: session.user.agencyId,
        creatorId: validatedData.creatorId,
        templateId: validatedData.templateId || null,
        title: validatedData.title,
        description: validatedData.description || null,
        dueOn: due?.dueOn ?? null,
        dueDate: due?.dueDate ?? null,
        urgency: validatedData.urgency,
        messaging,
        requirements,
        fields: validatedData.fields || [],
        status: validatedData.saveAsDraft ? "DRAFT" : "PENDING",
        // A plain draft still lets them know when it's published, as before
        ...(sendAt ? { sendAt, notifyOnSend: validatedData.sendNotification } : {}),
      },
      include: {
        creator: true,
      },
    });

    // A custom's sale price, when their contract has a clause covering this request
    if (validatedData.salePrice && access.has("creators.contract")) {
      const customs = readContract(creator.contract)?.customs;
      const templateName = validatedData.templateId
        ? (await db.requestTemplate.findFirst({ where: { id: validatedData.templateId, agencyId: session.user.agencyId }, select: { name: true } }))?.name
        : null;
      if (customs && isCustomRequest(customs, { templateId: validatedData.templateId, templateName, title: validatedData.title })) {
        await db.customSale
          .create({
            data: {
              agencyId: session.user.agencyId,
              creatorId: creator.id,
              requestId: contentRequest.id,
              requestTitle: contentRequest.title,
              salePriceCents: Math.round(validatedData.salePrice * 100),
              currency: validatedData.saleCurrency || customs.currency,
              // A draft's clock starts when it's sent
              sentAt: validatedData.saveAsDraft ? null : contentRequest.createdAt,
              createdById: session.user.id,
              createdByName: session.user.name ?? null,
            },
          })
          .catch((e) => console.error("Saving a custom's sale price failed:", e));
      }
    }

    // Fire webhook for new request (not drafts)
    // after() keeps the serverless function alive until delivery finishes
    if (!validatedData.saveAsDraft) {
      const agencyId = session.user.agencyId;
      after(() =>
        dispatchWebhookEvent(agencyId, "request.created", {
          requestId: contentRequest.id,
          title: contentRequest.title,
          creatorId: contentRequest.creatorId,
          creatorName: contentRequest.creator.name,
          dueDate: contentRequest.dueDate?.toISOString() || null,
          urgency: contentRequest.urgency,
        })
      );
    }

    // Send notification if requested (and not a draft)
    if (validatedData.sendNotification && !validatedData.saveAsDraft) {
      const portalLink = `${process.env.APP_URL}/portal/${creator.id}/requests/${contentRequest.id}`;
      const dueDate = formatDueLong(dayKeyOf(contentRequest.dueOn), "No specific due date");

      // Email and/or text, as the request's messaging plan says (src/lib/messaging.ts)
      await deliver(
        "request.new",
        { agencyId: contentRequest.agencyId, creator, request: contentRequest },
        {
          email: () =>
            sendContentRequestEmail({
              to: creator.email,
              creatorName: nameTheySee(creator),
              agencyName: session.user.agencyName,
              requestTitle: validatedData.title,
              dueDate,
              portalLink,
            }),
          sms: (to) =>
            sendContentRequestSms({
              to,
              creatorName: nameTheySee(creator),
              requestTitle: validatedData.title,
              portalLink,
            }),
        }
      );
    }

    // Log activity
    await db.activityLog.create({
      data: {
        userId: session.user.id,
        action: sendAt ? "request.scheduled" : validatedData.saveAsDraft ? "request.drafted" : "request.created",
        entityType: "ContentRequest",
        entityId: contentRequest.id,
        metadata: {
          title: validatedData.title,
          creatorName: creator.name,
          isDraft: validatedData.saveAsDraft,
          ...(sendAt ? { sendAt: sendAt.toISOString() } : {}),
        },
      },
    });

    // Schedule auto-reminders if request has a due date and is not a draft
    let reminderScheduleResult = null;
    if (validatedData.dueDate && !validatedData.saveAsDraft) {
      try {
        reminderScheduleResult = await scheduleRemindersForRequest(contentRequest.id);
      } catch (error) {
        // Log but don't fail the request creation
        console.error("Failed to schedule auto-reminders:", error);
      }
    }

    // Invalidate request list cache
    invalidateCache.request(contentRequest.id, session.user.agencyId);

    return NextResponse.json(redactCreatorsIn(access, {
      ...contentRequest,
      reminderSchedule: reminderScheduleResult
        ? {
            count: reminderScheduleResult.remindersCreated,
            summary: formatReminderSchedule(reminderScheduleResult.reminders),
            configSource: reminderScheduleResult.config.source,
          }
        : null,
    }), { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    console.error("Error creating request:", error);
    return NextResponse.json(
      { error: "Failed to create request" },
      { status: 500 }
    );
  }
}
