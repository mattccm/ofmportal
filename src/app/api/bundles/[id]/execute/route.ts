import { NextRequest, NextResponse } from "next/server";
import { creatorWhere, requireAccess } from "@/lib/access/server";
import { db } from "@/lib/db";
import { z } from "zod";
import { sendContentRequestEmail } from "@/lib/email";
import { sendContentRequestSms } from "@/lib/sms";
import { Prisma } from "@prisma/client";
import { snapshotFromTemplate } from "@/lib/messaging";
import { deliver } from "@/lib/messaging-server";
import { parseDueInput, dayFromInput, addDaysToKey, todayIn, dueFromDay, safeTimeZone, dayKeyOf, formatDueDay, formatDueLong } from "@/lib/due";
import { staffTimeZone } from "@/lib/due-server";
import type { BundleExecutionResult } from "@/types/request-bundles";
import { nameTheySee } from "@/lib/creator-name";

// VALIDATION SCHEMA

const executeSchema = z.object({
  creatorIds: z.array(z.string()).min(1, "At least one creator is required"),
  sendNotifications: z.boolean().default(true),
  startDate: z.string().optional(), // ISO date string
  overrides: z
    .array(
      z.object({
        templateId: z.string(),
        dueDate: z.string().optional(),
        urgency: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
        sendNotification: z.boolean().optional(),
      })
    )
    .optional(),
});

// POST - Execute bundle

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requireAccess("bundles.run");
    if (gate.error) return gate.error;
    const { session, access } = gate;

    const { id: bundleId } = await params;
    const body = await req.json();
    const validatedData = executeSchema.parse(body);

    // Fetch bundle
    const bundle = await db.requestBundle.findFirst({
      where: {
        id: bundleId,
        agencyId: session.user.agencyId,
      },
    });

    if (!bundle) {
      return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
    }

    const templateIds = bundle.templateIds as string[];
    const templateConfigs = bundle.templateConfigs as {
      templateId: string;
      defaultDueDays?: number;
      defaultUrgency?: string;
      autoAssign?: boolean;
      staggerDays?: number;
    }[];

    // Verify creators belong to this agency
    const creators = await db.creator.findMany({
      where: { AND: [creatorWhere(access), { id: { in: validatedData.creatorIds } }] },
    });

    if (creators.length !== validatedData.creatorIds.length) {
      return NextResponse.json(
        { error: "One or more creators not found or unauthorized" },
        { status: 400 }
      );
    }

    // Fetch templates
    const templates = await db.requestTemplate.findMany({
      where: {
        id: { in: templateIds },
        agencyId: session.user.agencyId,
      },
    });

    const templateMap = new Map(templates.map((t) => [t.id, t]));

    // Build override map for quick lookup
    const overrideMap = new Map(
      (validatedData.overrides || []).map((o) => [o.templateId, o])
    );

    // Calculate base date
    // A calendar day; with none given, each creator's own today
    const pickerTz = await staffTimeZone(session.user.id);
    const startDay = validatedData.startDate ? dayFromInput(validatedData.startDate, pickerTz) : null;

    // Results tracking
    const result: BundleExecutionResult = {
      bundleId,
      bundleName: bundle.name,
      createdRequests: [],
      failedRequests: [],
      totalCreated: 0,
      totalFailed: 0,
    };

    // Create requests for each creator and template
    for (const creator of creators) {
      for (const templateId of templateIds) {
        try {
          const template = templateMap.get(templateId);
          if (!template) {
            result.failedRequests.push({
              templateId,
              creatorId: creator.id,
              error: `Template ${templateId} not found`,
            });
            result.totalFailed++;
            continue;
          }

          // Get config and override
          const config = templateConfigs.find((c) => c.templateId === templateId) || {} as {
            templateId?: string;
            staggerDays?: number;
            defaultDueDays?: number;
            defaultUrgency?: string;
          };
          const override = overrideMap.get(templateId);

          // Calculate due date
          const staggerDays = config.staggerDays || 0;
          const dueDays = config.defaultDueDays || template.defaultDueDays;
          // Calendar days from the start day, due at the end of the creator's own day
          const due =
            (override?.dueDate ? parseDueInput(override.dueDate, creator.timezone, pickerTz) : null) ??
            dueFromDay(
              addDaysToKey(startDay ?? todayIn(safeTimeZone(creator.timezone)), staggerDays + dueDays),
              creator.timezone
            );
          const dueDate = due.dueDate;
          const dueDay = dayKeyOf(due.dueOn)!;

          // Determine urgency
          const urgency = (
            override?.urgency ||
            config.defaultUrgency ||
            template.defaultUrgency
          ) as "LOW" | "NORMAL" | "HIGH" | "URGENT";

          // Parse template fields
          let fields: unknown[] = [];
          try {
            if (typeof template.fields === "string") {
              fields = JSON.parse(template.fields);
            } else if (Array.isArray(template.fields)) {
              fields = template.fields;
            }
          } catch {
            fields = [];
          }

          // Create request
          const contentRequest = await db.contentRequest.create({
            data: {
              agencyId: session.user.agencyId,
              creatorId: creator.id,
              templateId: template.id,
              title: template.name,
              description: template.description || null,
              dueOn: due.dueOn,
              dueDate,
              urgency,
              // Snapshot of the template's messaging plan
              messaging: (snapshotFromTemplate(template) as Prisma.InputJsonValue | null) ?? Prisma.DbNull,
              requirements: template.richContent
                ? JSON.parse(JSON.stringify({ _richContent: template.richContent }))
                : {},
              fields: JSON.parse(
                JSON.stringify((fields as Record<string, unknown>[]).map((f) => ({ ...f, value: "" })))
              ),
              status: "PENDING",
            },
          });

          // Track success
          result.createdRequests.push({
            requestId: contentRequest.id,
            templateId: template.id,
            templateName: template.name,
            creatorId: creator.id,
            creatorName: creator.name,
            title: contentRequest.title,
            dueDate: formatDueDay(dueDay),
            status: contentRequest.status,
          });
          result.totalCreated++;

          // Send notification if enabled
          const shouldNotify =
            override?.sendNotification ?? validatedData.sendNotifications;

          if (shouldNotify) {
            const portalLink = `${process.env.APP_URL}/portal/${creator.id}/requests/${contentRequest.id}`;
            const dueDateFormatted = formatDueLong(dueDay);

            // Email and/or text, as the request's messaging plan says
            await deliver(
              "request.new",
              { agencyId: contentRequest.agencyId, creator, request: contentRequest },
              {
                email: () =>
                  sendContentRequestEmail({
                    to: creator.email,
                    creatorName: nameTheySee(creator),
                    agencyName: session.user.agencyName,
                    requestTitle: template.name,
                    dueDate: dueDateFormatted,
                    portalLink,
                  }),
                sms: (to) =>
                  sendContentRequestSms({
                    to,
                    creatorName: nameTheySee(creator),
                    requestTitle: template.name,
                    portalLink,
                  }),
              }
            );
          }
        } catch (error) {
          console.error(
            `Failed to create request for template ${templateId} and creator ${creator.id}:`,
            error
          );
          result.failedRequests.push({
            templateId,
            creatorId: creator.id,
            error:
              error instanceof Error
                ? error.message
                : "Unknown error occurred",
          });
          result.totalFailed++;
        }
      }
    }

    // Log activity
    await db.activityLog.create({
      data: {
        userId: session.user.id,
        action: "bundle.executed",
        entityType: "RequestBundle",
        entityId: bundleId,
        metadata: {
          bundleName: bundle.name,
          creatorCount: creators.length,
          requestsCreated: result.totalCreated,
          requestsFailed: result.totalFailed,
        },
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    console.error("Error executing bundle:", error);
    return NextResponse.json(
      { error: "Failed to execute bundle" },
      { status: 500 }
    );
  }
}
