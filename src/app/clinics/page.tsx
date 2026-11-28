import { redirect } from "next/navigation";
import {
  MotherClinicsClient,
  type ClinicDirectoryItem,
} from "@/components/MotherClinicsClient";
import { MotherShell } from "@/components/MotherShell";
import { UserRole } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherClinicsPage() {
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

  const [facilities, relationships] = await Promise.all([
    prisma.clinicFacility.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        kmhfrCode: true,
        locationSummary: true,
      },
    }),
    prisma.clinicRelationship.findMany({
      where: { motherId },
      orderBy: { requestedAt: "desc" },
      select: {
        id: true,
        clinicId: true,
        currentState: true,
        requestedAt: true,
        decidedAt: true,
      },
    }),
  ]);

  const latestByClinicId = new Map<
    string,
    {
      relationshipId: string;
      currentState: ClinicDirectoryItem["latestState"];
      requestedAt: string;
      decidedAt: string | null;
    }
  >();

  for (const rel of relationships) {
    if (!latestByClinicId.has(rel.clinicId)) {
      latestByClinicId.set(rel.clinicId, {
        relationshipId: rel.id,
        currentState: rel.currentState,
        requestedAt: formatDateOnly(rel.requestedAt),
        decidedAt: rel.decidedAt ? formatDateOnly(rel.decidedAt) : null,
      });
    }
  }

  const clinics: ClinicDirectoryItem[] = facilities.map((facility) => {
    const latest = latestByClinicId.get(facility.id);
    return {
      id: facility.id,
      name: facility.name,
      kmhfrCode: facility.kmhfrCode,
      locationSummary: facility.locationSummary,
      relationshipId: latest?.relationshipId ?? null,
      latestState: latest?.currentState ?? "NONE",
      requestedAt: latest?.requestedAt ?? null,
    };
  });

  return (
    <MotherShell activeTab="profile">
      <MotherClinicsClient clinics={clinics} />
    </MotherShell>
  );
}
