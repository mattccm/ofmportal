/**
 * Scheduled requests: a request saved now that goes to the creator later.
 * It waits as a DRAFT with ContentRequest.sendAt; api/cron/scheduled-requests
 * sends it (src/lib/request-publish.ts). Shared by the composer, the request
 * page and the API, so they agree on what a valid send time is.
 */
import { isDayKey, zonedTimeToInstant, type DayKey } from "@/lib/due";

/** The cron runs every 5 minutes: a request goes out within this of its time */
export const SEND_WINDOW_MINUTES = 5;
/** How far ahead a request can be scheduled */
export const MAX_SCHEDULE_DAYS = 366;

/** Times offered in the picker: every 30 minutes, "00:00" to "23:30" */
export const SEND_TIMES: string[] = Array.from({ length: 48 }, (_, i) =>
  `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`
);

/** The time a new schedule starts at */
export const DEFAULT_SEND_TIME = "09:00";

/** "09:00" → "9:00 am" */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** A day and "HH:mm" in a time zone → the moment it names */
export function sendInstant(day: DayKey, hhmm: string, tz: string): Date | null {
  if (!isDayKey(day) || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (h > 23 || m > 59) return null;
  return zonedTimeToInstant(day, h, m, 0, tz);
}

/**
 * Why a send time can't be used, or null when it can. `dueDate` is the
 * request's deadline (the end of its due day in the creator's time zone).
 */
export function sendTimeProblem(sendAt: Date, dueDate: Date | null, now: Date = new Date()): string | null {
  if (Number.isNaN(sendAt.getTime())) return "Pick a day and time to send it.";
  // A minute's grace for the time it takes to press the button
  if (sendAt.getTime() < now.getTime() - 60_000) return "That send time has passed. Pick a later one.";
  if (sendAt.getTime() > now.getTime() + MAX_SCHEDULE_DAYS * 86_400_000) return "Pick a send time within a year.";
  if (dueDate && sendAt.getTime() > dueDate.getTime()) return "It would send after it's due. Send it earlier or move the due date.";
  return null;
}
