import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { DashboardLayoutClient } from "@/components/layout/dashboard-layout-client";
import { getPageAccess, toClientAccess } from "@/lib/access/server";
import { AccessProvider } from "@/lib/access/client";
import { ViewerTimeZoneProvider } from "@/components/title-wall/viewer-time";
import { StaffTimeZoneSync } from "@/components/dates/staff-timezone-sync";
import { staffTimeZone } from "@/lib/due-server";
import { db } from "@/lib/db";
import { StaffMeProvider, type StaffMe } from "@/components/layout/staff-me";
import { LanguageProvider } from "@/components/i18n/language-provider";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.agencyId) {
    redirect("/login");
  }

  // What this person may see and do, for the nav and every page's controls
  const access = await getPageAccess();
  // Every moment on staff screens reads in this person's own time zone; the
  // server passes it so the server render and the browser print the same text
  const viewerTz = (await staffTimeZone(access.userId)) ?? "UTC";
  // Their name and picture as saved now, for the account button (see staff-me.tsx)
  const meRow = await db.user
    .findUnique({ where: { id: access.userId }, select: { name: true, email: true, avatar: true, image: true } })
    .catch(() => null);
  const me: StaffMe | null = meRow
    ? { name: meRow.name, email: meRow.email, image: meRow.avatar || meRow.image || null }
    : null;

  return (
    // Staff screens stay English, also where they share a component with creators
    <LanguageProvider initial="en" pinned>
      <AccessProvider value={toClientAccess(access)}>
        <ViewerTimeZoneProvider value={viewerTz}>
          <StaffTimeZoneSync current={viewerTz} />
          <StaffMeProvider value={me}>
            <DashboardLayoutClient>{children}</DashboardLayoutClient>
          </StaffMeProvider>
        </ViewerTimeZoneProvider>
      </AccessProvider>
    </LanguageProvider>
  );
}
