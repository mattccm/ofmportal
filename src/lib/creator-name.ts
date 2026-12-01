/**
 * A creator has two names:
 *
 *   name        what the team calls them (often a stage name): every staff
 *               screen, list, search, notification and export
 *   portalName  what the creator sees and is called (often their real name):
 *               their portal, and every email, text and notification sent to
 *               them. Empty = the same as name.
 *
 * Anything a creator reads goes through nameTheySee / firstNameTheySee.
 * Client-safe.
 */

/**
 * portalName is required (null when unset) on purpose: a creator loaded
 * without it fails to compile here instead of quietly showing the team's name.
 */
export interface TwoNames {
  name: string;
  portalName: string | null;
}

/** The name the creator sees and is called by */
export function nameTheySee(c: TwoNames | null | undefined): string {
  if (!c) return "";
  return c.portalName?.trim() || c.name?.trim() || "";
}

/** Their first name, as they see it ("Ana" from "Ana Lopez") */
export function firstNameTheySee(c: TwoNames | null | undefined): string {
  return nameTheySee(c).split(/\s+/)[0] ?? "";
}

/** A portal name worth storing: trimmed, and null when it's empty or the same as name */
export function cleanPortalName(portalName: unknown, name: string): string | null {
  if (typeof portalName !== "string") return null;
  const v = portalName.trim().replace(/\s+/g, " ").slice(0, 100);
  return v && v !== name.trim() ? v : null;
}
