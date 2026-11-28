import { redirect } from "next/navigation";
import {
  ClinicRequestsClient,
  type ApprovedMotherConnection,
  type PendingMotherRequest,
} from "@/components/ClinicRequestsClient";
import { ClinicShell } from "@/components/ClinicShell";
import {
  GrantState,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ClinicRequestsPage() {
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

  // AC-18: Pending requests strictly query ONLY id, requestedAt, and mother.fullName.
  // Never query or pass dateOfBirth, email, phone, or clinical records for pending requests.
  const [facility, pendingRows, approvedRows] = await Promise.all([
    prisma.clinicFacility.findUnique({
      where: { id: clinicId },
      select: { name: true },
    }),
    prisma.clinicRelationship.findMany({
      where: {
        clinicId,
        currentState: RelationshipState.PENDING,
      },
      orderBy: { requestedAt: "desc" },
      select: {
        id: true,
        requestedAt: true,
        mother: {
          select: {
            fullName: true,
          },
        },
      },
    }),
    prisma.clinicRelationship.findMany({
      where: {
        clinicId,
        currentState: RelationshipState.APPROVED,
      },
      orderBy: { decidedAt: "desc" },
      select: {
        id: true,
        decidedAt: true,
        mother: {
          select: {
            fullName: true,
            dateOfBirth: true,
            phone: true,
            user: {
              select: {
                email: true,
              },
            },
          },
        },
        _count: {
          select: {
            recordAccessGrants: {
              where: { currentState: GrantState.ACTIVE },
            },
          },
        },
      },
    }),
  ]);

  const pending: PendingMotherRequest[] = pendingRows.map((row) => ({
    id: row.id,
    motherName: row.mother.fullName,
    requestedDate: formatDateOnly(row.requestedAt),
  }));

  const approved: ApprovedMotherConnection[] = approvedRows.map((row) => ({
    id: row.id,
    motherName: row.mother.fullName,
    dateOfBirth: formatDateOnly(row.mother.dateOfBirth),
    email: row.mother.user.email,
    phone: row.mother.phone,
    approvedDate: row.decidedAt ? formatDateOnly(row.decidedAt) : null,
    activeGrantCount: row._count.recordAccessGrants,
  }));

  return (
    <ClinicShell
      role={user.role}
      isDesignatedVerifier={user.isDesignatedVerifier}
      email={user.email}
      clinicName={facility?.name ?? null}
    >
      <ClinicRequestsClient pending={pending} approved={approved} />
    </ClinicShell>
  );
}
