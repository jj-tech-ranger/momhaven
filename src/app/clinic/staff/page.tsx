import { redirect } from "next/navigation";
import { ClinicShell } from "@/components/ClinicShell";
import {
  ClinicStaffClient,
  type ClinicStaffMember,
} from "@/components/ClinicStaffClient";
import { UserRole } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ClinicStaffPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/clinic/login");
  }

  if (user.role === UserRole.MOTHER) {
    redirect("/home");
  }

  if (user.role !== UserRole.CLINIC_ACCOUNT_HOLDER || !user.clinicId) {
    redirect("/clinic");
  }

  const clinicId = user.clinicId;

  const [facility, staffRows] = await Promise.all([
    prisma.clinicFacility.findUnique({
      where: { id: clinicId },
      select: { name: true },
    }),
    prisma.clinicStaffIdentity.findMany({
      where: { clinicId },
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          select: {
            email: true,
          },
        },
      },
    }),
  ]);

  const staff: ClinicStaffMember[] = staffRows.map((row) => ({
    id: row.id,
    fullName: row.fullName,
    email: row.user.email,
    isDesignatedVerifier: row.isDesignatedVerifier,
    isActive: row.isActive && row.removedAt === null,
    removedDate: row.removedAt ? formatDateOnly(row.removedAt) : null,
  }));

  return (
    <ClinicShell
      role={user.role}
      isDesignatedVerifier={user.isDesignatedVerifier}
      email={user.email}
      clinicName={facility?.name ?? null}
    >
      <ClinicStaffClient staff={staff} />
    </ClinicShell>
  );
}
