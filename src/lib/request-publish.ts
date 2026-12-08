import { after } from "next/server";
import { db } from "@/lib/db";
import { sendContentRequestEmail } from "@/lib/email";
import { sendContentRequestSms } from "@/lib/sms";
import { deliver } from "@/lib/messaging-server";
import { invalidateCache } from "@/lib/cache";
import { scheduleRemindersForRequest } from "@/lib/auto-reminder-scheduler";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { getAppUrl } from "@/lib/app-url";
import { dueLong } from "@/lib/due";
import { nameTheySee } from "@/lib/creator-name";

/**
 * Send a draft to its creator: DRAFT → PENDING, then everything creating a
 * request that isn't a draft does: the creator's email and/or text (as the
 * request's messaging plan says, when `notify`), the request.created webhook,
 * auto-reminders and a custom's delivery clock. Used by "Publish request" /
 * "Send now" and by the scheduled-requests cron. Call it from a route
 * handler: the webhook goes out in after().
 *
 * Returns null when the request isn't a draft any more (sent by someone else,
 * or by the cron, a moment ago).
 */
export async function publishDraft(opts: {
  id: string;
  agencyId: string;
  agencyName: string;
  /** Who pressed the button; null for the cron */
  userId: string | null;
  notify: boolean;
}): Promise<{ emailSent: boolean } | null> {
  const { id, agencyId } = opts;
  const now = new Date();

  // Claim the draft first, so a double click (or a click as the cron runs) can't send it twice
  const claim = await db.contentRequest.updateMany({
    where: { id, agencyId, status: "DRAFT" },
    data: { status: "PENDING", sendAt: null, sentAt: now },
  });
  if (claim.count === 0) return null;

  const request = await db.contentRequest.findUnique({ where: { id }, include: { creator: true } });
  if (!request) return null;
  const creator = request.creator;

  // A custom's delivery clock starts now that it's sent
  await db.customSale.updateMany({ where: { requestId: id }, data: { sentAt: now } }).catch(() => {});

  // Tell the creator. Failures are logged and never undo the send.
  let emailSent = false;
  if (opts.notify && !creator.archivedAt) {
    const portalLink = `${getAppUrl()}/creator/requests/${id}`;
    const dueDate = dueLong(request, "No specific due date");
    const sent = await deliver(
      "request.new",
      { agencyId, creator, request },
      {
        email: () =>
          sendContentRequestEmail({
            to: creator.email,
            creatorName: nameTheySee(creator),
            agencyName: opts.agencyName,
            requestTitle: request.title,
            dueDate,
            portalLink,
            agencyId,
          }),
        sms: (to) =>
          sendContentRequestSms({
            to,
            creatorName: nameTheySee(creator),
            requestTitle: request.title,
            portalLink,
          }),
      }
    );
    emailSent = sent.email;
  }

  // after() keeps the serverless function alive until delivery finishes
  after(() =>
    dispatchWebhookEvent(agencyId, "request.created", {
      requestId: request.id,
      title: request.title,
      creatorId: request.creatorId,
      creatorName: creator.name,
      dueDate: request.dueDate?.toISOString() || null,
      urgency: request.urgency,
    })
  );

  // Auto-reminders, now that the request is live
  if (request.dueDate) {
    try {
      await scheduleRemindersForRequest(id);
    } catch (error) {
      console.error("Failed to schedule auto-reminders:", error);
    }
  }

  await db.activityLog.create({
    data: {
      userId: opts.userId,
      action: "request.published",
      entityType: "ContentRequest",
      entityId: id,
      metadata: {
        title: request.title,
        creatorName: creator.name,
        ...(opts.userId ? {} : { scheduled: true }),
        notified: opts.notify,
      },
    },
  });

  invalidateCache.request(id, agencyId);
  return { emailSent };
}
