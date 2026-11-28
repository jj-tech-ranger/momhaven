import { redirect } from "next/navigation";
import {
  MotherNotificationsClient,
  type SerializedNotification,
} from "@/components/MotherNotificationsClient";
import { MotherShell } from "@/components/MotherShell";
import { UserRole } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherNotificationsPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const rows = await prisma.inAppNotification.findMany({
    where: { userId: user.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const notifications: SerializedNotification[] = rows.map((row) => ({
    id: row.id,
    clinicName: row.clinicName,
    messageText: row.messageText,
    isRead: row.readAt !== null,
    createdDate: formatDateOnly(row.createdAt),
  }));

  return (
    <MotherShell activeTab="profile">
      <MotherNotificationsClient notifications={notifications} />
    </MotherShell>
  );
}
