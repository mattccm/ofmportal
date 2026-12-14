"use client";

import { useRef, useState } from "react";
import { EyeOff, Image as ImageIcon, Play, RotateCw, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLang } from "@/components/i18n/language-provider";
import { usePeek } from "./motion";
import { usePreviewsShown } from "./previews-shown";

export interface DiscreetPreviewProps {
  /**
   * The preview image URL (a signed thumbnail or poster). It is NOT requested
   * until the preview is revealed: no <img> is rendered before that.
   */
  src?: string | null;
  /** What the preview shows, for the revealed image's alt text and the button label */
  label: string;
  kind?: "photo" | "video" | "text";
  /** Short caption in the corner: "0:24", "3 photos" */
  caption?: string;
  /** A dominant colour of the upload, drawn as a blurred tone field before reveal */
  tone?: string;
  /**
   * Controlled reveal. When omitted the preview follows the device-wide
   * "Show previews" setting (usePreviewsShown): a click shows or hides every
   * preview, on every page, until it is clicked again. Press-and-hold peeks.
   */
  revealed?: boolean;
  onRevealedChange?: (revealed: boolean) => void;
  /**
   * The image didn't load (most often a preview link that expired). Fetch a
   * fresh `src` to try again; a new `src` clears the failed state.
   */
  onLoadError?: () => void;
  /** Press-and-hold delay before a peek (ms) */
  holdMs?: number;
  /** Aspect ratio of the plate, e.g. "4 / 3" (default "1 / 1") */
  aspect?: string;
  className?: string;
}

/**
 * A discreet preview. Hidden, it is a flat tone plate with an eye-off icon:
 * nothing of the content is shown and the image is not even loaded. Click (or
 * Space/Enter) shows or hides previews on this device (see usePreviewsShown);
 * press and hold, or hold P, peeks for as long as it is held. Pass `revealed`
 * to drive it yourself. With no `src` it renders the empty state ("Nothing
 * yet"). An image that fails to load says so and offers a retry.
 *
 * @example
 * <DiscreetPreview src={signedThumbUrl} label="Teaser clip" kind="video" caption="0:24" aspect="16 / 9" />
 */
export function DiscreetPreview({
  src,
  label,
  kind = "photo",
  caption,
  tone,
  revealed,
  onRevealedChange,
  onLoadError,
  holdMs = 280,
  aspect = "1 / 1",
  className,
}: DiscreetPreviewProps) {
  const { t } = useLang();
  const [shown, setShown] = usePreviewsShown();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // Bumped to load the image again, even from the same link
  const [attempt, setAttempt] = useState(0);
  // One automatic retry per tile; after that a tap retries, so a file the browser can't show never loops
  const autoRetried = useRef(false);
  const { peeking, handlers, consumeHold } = usePeek(holdMs);
  const controlled = revealed !== undefined;
  const on = (controlled ? revealed : shown) || peeking;
  const failed = !!src && failedSrc === src;
  const KindIcon = kind === "video" ? Play : kind === "text" ? Type : ImageIcon;

  if (!src && kind !== "text") {
    return (
      <span
        className={cn("tw-preview", className)}
        data-empty="true"
        style={{ aspectRatio: aspect }}
        aria-hidden="true"
      >
        {t("Nothing yet")}
      </span>
    );
  }

  const toggle = () => {
    if (consumeHold()) return;
    // A failed image: the click tries it again rather than hiding it
    if (on && failed) {
      setFailedSrc(null);
      setAttempt((n) => n + 1);
      onLoadError?.();
      return;
    }
    const next = !(controlled ? revealed : shown);
    if (!controlled) setShown(next);
    onRevealedChange?.(next);
  };

  return (
    <button
      type="button"
      className={cn("tw-preview", className)}
      data-revealed={on ? "true" : "false"}
      style={{ aspectRatio: aspect }}
      aria-pressed={on}
      aria-label={
        on && failed
          ? t("The preview of {label} didn't load. Try again", { label })
          : t(on ? "Hide preview of {label}" : "Show preview of {label}", { label })
      }
      onClick={toggle}
      {...handlers}
    >
      {!on && tone && <span className="tw-preview-tone" style={{ backgroundColor: tone }} aria-hidden="true" />}
      {on && failed ? (
        <span className="tw-preview-failed">
          <RotateCw className="size-4" aria-hidden="true" strokeWidth={1.75} />
          {t("Didn't load. Tap to retry")}
        </span>
      ) : on && src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs; next/image would cache them
        <img
          key={attempt}
          className="tw-preview-img"
          src={src}
          alt={label}
          decoding="async"
          draggable={false}
          onError={() => {
            if (autoRetried.current) return setFailedSrc(src);
            // First failure: load it again at once (a dropped connection), and
            // ask the parent for a fresh link in case this one expired
            autoRetried.current = true;
            setAttempt((n) => n + 1);
            onLoadError?.();
          }}
        />
      ) : (
        <EyeOff className="tw-preview-eye" aria-hidden="true" strokeWidth={1.5} />
      )}
      {caption && (
        <span className="tw-preview-kind" aria-hidden="true">
          <KindIcon className="size-3" strokeWidth={1.75} />
          {caption}
        </span>
      )}
    </button>
  );
}
