import { NextRequest, NextResponse } from "next/server";
import { forbidden, requireAccess } from "@/lib/access/server";
import { TASK_TYPE_KEY, targetsInScope } from "../../../recurring-requests/scope";
import { db } from "@/lib/db";
import { dueInDays, dueLong } from "@/lib/due";
import { sendContentRequestEmail } from "@/lib/email";
import { sendContentRequestSms } from "@/lib/sms";
import { Prisma } from "@prisma/client";
import { snapshotFromTemplate } from "@/lib/messaging";
import { deliver } from "@/lib/messaging-server";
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

// TASK EXECUTION LOGIC

interface TaskResult {
  success: boolean;
  error?: string;
  resultData?: {
    createdRequestIds?: string[];
    sentReminderCount?: number;
    archivedCount?: number;
  };
}

async function executeCreateRequest(
  task: { agencyId: string; creatorIds: unknown; templateId: string | null },
  user: { id: string; agencyId: string; agencyName: string }
): Promise<TaskResult> {
  if (!task.templateId) {
    throw new Error("Missing template ID");
  }

  // Get template
  const template = await db.requestTemplate.findFirst({
    where: { id: task.templateId, agencyId: task.agencyId },
  });

  if (!template) {
    throw new Error("Template not found");
  }

  // Get creators
  const creatorIds = (task.creatorIds as string[]) || [];

  if (creatorIds.length === 0) {
    throw new Error("No creators specified");
  }

  const creators = await db.creator.findMany({
    where: {
      id: { in: creatorIds },
      agencyId: task.agencyId,
    },
  });

  const createdRequestIds: string[] = [];

  for (const creator of creators) {
    // Due in N calendar days from the creator's today, at the end of their day
    const due = dueInDays(template.defaultDueDays, creator.timezone);
    // Create request
    const request = await db.contentRequest.create({
      data: {
        agencyId: task.agencyId,
        creatorId: creator.id,
        templateId: task.templateId,
        title: template.name,
        description: template.description,
        dueOn: due.dueOn,
        dueDate: due.dueDate,
        urgency: template.defaultUrgency,
        // Snapshot of the template's messaging plan
        messaging: (snapshotFromTemplate(template) as Prisma.InputJsonValue | null) ?? Prisma.DbNull,
        requirements: {},
        fields: parseTemplateFields(template.fields) as Prisma.InputJsonValue,
        status: "PENDING",
      },
    });

    createdRequestIds.push(request.id);

    // Email and/or text, as the request's messaging plan says
    const portalLink = `${process.env.APP_URL}/portal/${creator.id}/requests/${request.id}`;
    await deliver(
      "request.new",
      { agencyId: task.agencyId, creator, request },
      {
        email: () =>
          sendContentRequestEmail({
            to: creator.email,
            creatorName: nameTheySee(creator),
            agencyName: user.agencyName,
            requestTitle: request.title,
            dueDate: dueLong(due),
            portalLink,
          }),
        sms: (to) => sendContentRequestSms({ to, creatorName: nameTheySee(creator), portalLink }),
      }
    );
  }

  return {
    success: true,
    resultData: { createdRequestIds },
  };
}

async function executeApplyBundle(
  task: { agencyId: string; creatorIds: unknown; bundleId: string | null },
  user: { id: string; agencyId: string; agencyName: string }
): Promise<TaskResult> {
  if (!task.bundleId) {
    throw new Error("Missing bundle ID");
  }

  // Get bundle
  const bundle = await db.requestBundle.findFirst({
    where: { id: task.bundleId, agencyId: task.agencyId },
  });

  if (!bundle) {
    throw new Error("Bundle not found");
  }

  const creatorIds = (task.creatorIds as string[]) || [];
  const createdRequestIds: string[] = [];

  // Get templates from bundle
  const templateIds = bundle.templateIds as string[];
  const templates = await db.requestTemplate.findMany({
    where: { id: { in: templateIds }, agencyId: task.agencyId },
  });

  const creators = await db.creator.findMany({
    where: {
      id: { in: creatorIds },
      agencyId: task.agencyId,
    },
  });

  for (const creator of creators) {
    for (const template of templates) {
      const due = dueInDays(template.defaultDueDays, creator.timezone);

      const request = await db.contentRequest.create({
        data: {
          agencyId: task.agencyId,
          creatorId: creator.id,
          templateId: template.id,
          title: template.name,
          description: template.description,
          dueOn: due.dueOn,
          dueDate: due.dueDate,
          urgency: template.defaultUrgency,
          requirements: {},
          fields: parseTemplateFields(template.fields) as Prisma.InputJsonValue,
          status: "PENDING",
        },
      });

      createdRequestIds.push(request.id);
    }
  }

  return {
    success: true,
    resultData: { createdRequestIds },
  };
}

async function executeSendReminder(
  task: { agencyId: string }
): Promise<TaskResult> {
  // Implementation for sending reminders
  return {
    success: true,
    resultData: { sentReminderCount: 1 },
  };
}

async function executeSendBulkEmail(
  task: { agencyId: string }
): Promise<TaskResult> {
  // Implementation for sending bulk emails
  return {
    success: true,
    resultData: {},
  };
}

async function executeTask(
  task: {
    id: string;
    agencyId: string;
    taskType: string;
    templateId: string | null;
    bundleId: string | null;
    creatorIds: unknown;
    creatorGroupIds: unknown;
  },
  user: { id: string; agencyId: string; agencyName: string }
): Promise<TaskResult> {
  let result: TaskResult = { success: true };

  try {
    // Update status to running
    await db.scheduledTask.update({
      where: { id: task.id },
      data: { status: "RUNNING" },
    });

    switch (task.taskType) {
      case "CREATE_REQUEST":
        result = await executeCreateRequest(task, user);
        break;
      case "APPLY_BUNDLE":
        result = await executeApplyBundle(task, user);
        break;
      case "SEND_REMINDER":
        result = await executeSendReminder(task);
        break;
      case "SEND_BULK_EMAIL":
        result = await executeSendBulkEmail(task);
        break;
      default:
        throw new Error(`Unknown task type: ${task.taskType}`);
    }

    // Update task status to completed
    await db.scheduledTask.update({
      where: { id: task.id },
      data: {
        status: "COMPLETED",
        executedAt: new Date(),
        error: null,
        resultData: result.resultData || {},
      },
    });

    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    // Update task status to failed
    await db.scheduledTask.update({
      where: { id: task.id },
      data: {
        status: "FAILED",
        executedAt: new Date(),
        error: errorMessage,
      },
    });

    return { success: false, error: errorMessage };
  }
}

// POST - Run task manually

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requireAccess("recurring.edit");
    if (gate.error) return gate.error;
    const { session, access } = gate;

    const { id } = await params;

    // Verify task exists and belongs to agency
    const task = await db.scheduledTask.findFirst({
      where: {
        id,
        agencyId: session.user.agencyId,
      },
    });

    if (!task || !(await targetsInScope(access, task))) {
      return NextResponse.json(
        { error: "Scheduled task not found" },
        { status: 404 }
      );
    }

    // Running it does the task's action, so that permission is needed too
    const actionKey = TASK_TYPE_KEY[task.taskType];
    if (actionKey && !access.has(actionKey)) return forbidden(actionKey);

    // Execute the task
    const result = await executeTask(task, session.user);

    // Log activity
    await db.activityLog.create({
      data: {
        userId: session.user.id,
        action: "scheduled_task.run_manually",
        entityType: "ScheduledTask",
        entityId: task.id,
        metadata: {
          name: task.name,
          taskType: task.taskType,
          success: result.success,
        },
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error running scheduled task:", error);
    return NextResponse.json(
      { error: "Failed to run scheduled task" },
      { status: 500 }
    );
  }
}
