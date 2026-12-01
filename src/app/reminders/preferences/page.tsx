import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import { ReminderPreferencesClient } from "@/components/ReminderPreferencesClient";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ReminderPreferencesPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const motherId = user.motherId;
  if (!motherId) {
    redirect("/home");
  }

  const existing = await prisma.reminderPreference.findUnique({
    where: { motherId },
  });

  return (
    <MotherShell activeTab="reminders">
      <ReminderPreferencesClient
        initialPreferences={{
          inAppEnabled: existing?.inAppEnabled ?? true,
          emailEnabled: existing?.emailEnabled ?? true,
          optedOut: existing?.optedOut ?? false,
          quietStartTime: existing?.quietStartTime ?? "21:00",
          quietEndTime: existing?.quietEndTime ?? "07:00",
        }}
      />
    </MotherShell>
  );
}
