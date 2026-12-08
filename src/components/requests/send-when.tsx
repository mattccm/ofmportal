"use client";

import * as React from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDay, useViewerTimeZone } from "@/components/title-wall";
import { addDaysToKey, timeZoneCity, todayIn, zonedParts, type DayKey } from "@/lib/due";
import { DEFAULT_SEND_TIME, SEND_TIMES, timeLabel } from "@/lib/request-schedule";
import { CalendarPopover, dayFromIso } from "./deadline-picker";

/** A day and time to send, in the viewer's time zone; null = now */
export type SendWhenValue = { day: DayKey; time: string } | null;

/**
 * When a request goes to the creator: now, or a day and time later (the
 * scheduled-requests cron sends it). Times are the viewer's own time zone,
 * like every other moment on the staff side.
 */
export function SendWhenField({
  value,
  onChange,
  allowNow = true,
  disabled,
  problem,
  id,
  className,
}: {
  value: SendWhenValue;
  onChange: (value: SendWhenValue) => void;
  /** Offer "Now" (the composer); a scheduled request uses "Send now" instead */
  allowNow?: boolean;
  disabled?: boolean;
  /** Why this time can't be used, shown in place of the line */
  problem?: string | null;
  id?: string;
  className?: string;
}) {
  const tz = useViewerTimeZone();
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const lineId = React.useId();
  const today = todayIn(tz);
  const tomorrow = addDaysToKey(today, 1);
  const time = value?.time ?? DEFAULT_SEND_TIME;
  const custom = !!value && value.day !== tomorrow;

  const chip = (pressed: boolean) =>
    cn(
      "inline-flex h-10 items-center gap-2 rounded-[var(--tw-r-ctl)] px-3.5 text-sm font-medium transition-colors duration-150 md:h-9",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acc",
      pressed ? "!bg-ink text-ground" : "bg-well text-ink shadow-[inset_0_0_0_1px_var(--tw-ctl)] hover:shadow-[inset_0_0_0_1px_var(--tw-ctl-hi)]",
      "disabled:pointer-events-none disabled:opacity-60"
    );

  return (
    <div className={className}>
      <div id={id} role="group" aria-label="When to send" aria-describedby={lineId} className="relative flex flex-wrap items-center gap-2">
        {allowNow && (
          <button type="button" disabled={disabled} aria-pressed={!value} className={chip(!value)} onClick={() => onChange(null)}>
            Now
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          aria-pressed={value?.day === tomorrow}
          className={chip(value?.day === tomorrow)}
          onClick={() => onChange({ day: tomorrow, time })}
        >
          Tomorrow
        </button>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-pressed={custom}
          className={chip(custom)}
          onClick={() => setOpen((o) => !o)}
        >
          <CalendarDays className="size-4" aria-hidden="true" />
          {custom ? formatDay(value.day) : "Pick a date"}
        </button>
        {value && (
          <Select value={time} onValueChange={(t) => onChange({ day: value.day, time: t })} disabled={disabled}>
            <SelectTrigger aria-label="Time to send" className="h-10 w-[118px] md:h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {SEND_TIMES.map((t) => (
                <SelectItem key={t} value={t}>
                  {timeLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {open && (
          <CalendarPopover
            value={value?.day ?? ""}
            min={dayFromIso(today)}
            note="It goes out at the time you pick on that day."
            onPick={(day) => {
              onChange({ day, time });
              setOpen(false);
              triggerRef.current?.focus();
            }}
            onClose={(refocus) => {
              setOpen(false);
              if (refocus) triggerRef.current?.focus();
            }}
            triggerRef={triggerRef}
          />
        )}
      </div>
      <p id={lineId} className={cn("mt-2 text-sm", problem ? "font-medium text-late" : "text-ink-2")} aria-live="polite">
        {problem ??
          (value ? (
            <>
              <span className="font-medium text-ink">
                Sends {formatDay(value.day)} at {timeLabel(time)}
              </span>{" "}
              your time ({timeZoneCity(tz)}). It waits in Requests as scheduled until then.
            </>
          ) : (
            "It goes to them as soon as you send it."
          ))}
      </p>
    </div>
  );
}

/** "Tue 10 Dec at 9:00 am": a scheduled moment in the viewer's time zone */
export function SendAtText({ at }: { at: Date | string }) {
  const tz = useViewerTimeZone();
  return <>{sendAtLabel(at, tz)}</>;
}

export function sendAtLabel(at: Date | string, tz: string): string {
  const d = new Date(at);
  const z = zonedParts(d, tz);
  return `${formatDay(d, tz)} at ${timeLabel(`${String(z.hour).padStart(2, "0")}:${String(z.minute).padStart(2, "0")}`)}`;
}
