"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useUser } from "@/hooks/use-session";

/**
 * The signed-in teammate as the server read them for this page (name, email,
 * picture, fresh from their record). The account button falls back to it
 * while the browser's session is still loading or failed to load, so it never
 * shows a placeholder ("US" for "User") or misses a picture uploaded after
 * they signed in.
 */
export interface StaffMe {
  name: string | null;
  email: string | null;
  image: string | null;
}

const StaffMeContext = createContext<StaffMe | null>(null);

export function StaffMeProvider({ value, children }: { value: StaffMe | null; children: ReactNode }) {
  return <StaffMeContext.Provider value={value}>{children}</StaffMeContext.Provider>;
}

/** Who's signed in: the live session first (it follows profile edits), then the server's read */
export function useStaffMe(): StaffMe & { agencyName: string | null } {
  const user = useUser();
  const me = useContext(StaffMeContext);
  return {
    name: user?.name || me?.name || null,
    email: user?.email || me?.email || null,
    image: user?.image || me?.image || null,
    agencyName: user?.agencyName || null,
  };
}
