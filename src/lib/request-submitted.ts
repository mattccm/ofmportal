import { after } from "next/server";
import { handleCreatorResponse } from "@/lib/auto-reminder-scheduler";
import { dispatchWebhookEvent } from "@/lib/webhooks";

/**
 * What follows a creator submitting a request, however it got submitted (the
 * Submit button, or sending its last field): the request.submitted webhook and
 * cancelling the reminders still waiting to go out.
 */
export async function afterRequestSubmitted(p: {
  agencyId: string;
  requestId: string;
  title: string;
  creatorId: string;
  creatorName: string;
  uploadCount: number;
}) {
  // after() keeps the webhook alive past the response
  after(() =>
    dispatchWebhookEvent(p.agencyId, "request.submitted", {
      requestId: p.requestId,
      title: p.title,
      creatorId: p.creatorId,
      creatorName: p.creatorName,
      uploadCount: p.uploadCount,
    })
  );
  await handleCreatorResponse(p.requestId, "submitted").catch((err) => {
    console.error("Error cancelling reminders on submit:", err);
  });
}
