"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useViewerTimeZone } from "@/components/title-wall";
import { addDaysToKey, localDay, todayIn, zonedParts } from "@/lib/due";
import { DEFAULT_SEND_TIME, SEND_TIMES, sendInstant, sendTimeProblem } from "@/lib/request-schedule";
import { SendWhenField, sendAtLabel, type SendWhenValue } from "./send-when";

/** A moment → the picker's day and time slot in this time zone */
function toValue(at: Date | string, tz: string): SendWhenValue {
  const z = zonedParts(new Date(at), tz);
  const time = `${String(z.hour).padStart(2, "0")}:${z.minute < 30 ? "00" : "30"}`;
  return { day: localDay(at, tz), time: SEND_TIMES.includes(time) ? time : DEFAULT_SEND_TIME };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestId: string;
  creatorName: string;
  sendAt: Date | string | null;
  notifyOnSend: boolean;
  /** The deadline, so it can't be scheduled after it */
  dueDate: Date | string | null;
};

/**
 * Schedule a draft, change when it sends, or take the schedule off (it stays
 * a draft). PATCH /api/requests/[id]/schedule.
 */
export function ScheduleDialog(props: Props) {
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open={props.open} onOpenChange={(o) => !busy && props.onOpenChange(o)}>
      <DialogContent className="sm:max-w-[520px]">
        {/* Mounted only while open, so each opening starts from the saved schedule */}
        <ScheduleForm {...props} onBusy={setBusy} />
      </DialogContent>
    </Dialog>
  );
}

function ScheduleForm({ onOpenChange, requestId, creatorName, sendAt, notifyOnSend, dueDate, onBusy }: Props & { onBusy: (busy: boolean) => void }) {
  const router = useRouter();
  const tz = useViewerTimeZone();
  // The saved schedule, or tomorrow at 9
  const [value, setValue] = React.useState<SendWhenValue>(() =>
    sendAt ? toValue(sendAt, tz) : { day: addDaysToKey(todayIn(tz), 1), time: DEFAULT_SEND_TIME }
  );
  const [notify, setNotify] = React.useState(notifyOnSend);
  const [saving, setSavingState] = React.useState<false | "save" | "clear">(false);
  const setSaving = (s: false | "save" | "clear") => {
    setSavingState(s);
    onBusy(!!s);
  };
  const first = creatorName.split(" ")[0] || "them";

  const at = value ? sendInstant(value.day, value.time, tz) : null;
  const problem = value ? (at ? sendTimeProblem(at, dueDate ? new Date(dueDate) : null) : "Pick a day and time to send it.") : null;

  const save = async (clear: boolean) => {
    if (!clear && (!at || problem)) return;
    setSaving(clear ? "clear" : "save");
    try {
      const res = await fetch(`/api/requests/${requestId}/schedule`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendAt: clear ? null : at!.toISOString(), notify }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't change when it sends");
      toast.success(clear ? "No longer scheduled. It stays a draft." : `It sends ${sendAtLabel(at!, tz)}.`);
      setSaving(false);
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change when it sends");
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{sendAt ? "Change when it sends" : "Send it later"}</DialogTitle>
        <DialogDescription>It goes to {first} on its own at this time, within a few minutes.</DialogDescription>
      </DialogHeader>
      <SendWhenField value={value} onChange={setValue} allowNow={false} disabled={!!saving} problem={problem} />
      <div className="flex items-start justify-between gap-6 rounded-[var(--tw-r-tile)] bg-tile px-4 py-3.5">
        <label htmlFor="schedule-notify" className="text-sm">
          <span id="schedule-notify-label" className="font-medium">Let {first} know when it sends</span>
          <span className="block text-[13px] text-ink-2">
            {notify ? "An email, plus a text if they prefer texts." : "Nothing is sent. It appears in their portal when it sends."}
          </span>
        </label>
        <Switch id="schedule-notify" aria-labelledby="schedule-notify-label" checked={notify} onCheckedChange={(v) => setNotify(!!v)} disabled={!!saving} />
      </div>
      <DialogFooter>
        {sendAt && (
          <Button type="button" variant="ghost" className="sm:mr-auto" disabled={!!saving} onClick={() => void save(true)}>
            {saving === "clear" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Don&apos;t schedule
          </Button>
        )}
        <Button type="button" variant="outline" disabled={!!saving} onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={!!saving || !at || !!problem} onClick={() => void save(false)}>
          {saving === "save" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {sendAt ? "Save" : "Schedule"}
        </Button>
      </DialogFooter>
    </>
  );
}
