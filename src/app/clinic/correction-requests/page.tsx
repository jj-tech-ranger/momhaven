import { redirect } from "next/navigation";
import { ClinicCorrectionRequestsClient } from "@/components/ClinicCorrectionRequestsClient";
import { ClinicShell } from "@/components/ClinicShell";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ClinicCorrectionRequestsPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/clinic/login");
  }

  if (user.role === UserRole.MOTHER) {
    redirect("/home");
  }

  if (user.role !== UserRole.HEALTHCARE_WORKER) {
    redirect("/clinic");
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
      <ClinicCorrectionRequestsClient />
    </ClinicShell>
  );
}
