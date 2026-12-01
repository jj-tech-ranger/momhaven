import { redirect } from "next/navigation";
import { ClinicRecordsListClient } from "@/components/ClinicRecordsListClient";
import { ClinicShell } from "@/components/ClinicShell";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ClinicGrantedRecordsPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/clinic/login");
  }

  if (user.role === UserRole.MOTHER) {
    redirect("/home");
  }

  const facility = user.clinicId
    ? await prisma.clinicFacility.findUnique({
        where: { id: user.clinicId },
        select: { name: true },
      })
    : null;

  return (
    <ClinicShell
      role={user.role}
      isDesignatedVerifier={user.isDesignatedVerifier}
      email={user.email}
      clinicName={facility?.name ?? null}
    >
      <ClinicRecordsListClient userRole={user.role} />
    </ClinicShell>
  );
}
