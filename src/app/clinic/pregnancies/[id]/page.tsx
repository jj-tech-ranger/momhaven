import { redirect } from "next/navigation";
import { ClinicPregnancyClient } from "@/components/ClinicPregnancyClient";
import { ClinicShell } from "@/components/ClinicShell";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

interface ClinicPregnancyPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ correctEntry?: string; requestId?: string }>;
}

export default async function ClinicPregnancyPage({
  params,
  searchParams,
}: ClinicPregnancyPageProps) {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/clinic/login");
  }

  if (user.role === UserRole.MOTHER) {
    redirect("/home");
  }

  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);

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
      <ClinicPregnancyClient
        pregnancyId={id}
        userRole={user.role}
        clinicId={user.clinicId ?? ""}
        isDesignatedVerifier={user.isDesignatedVerifier}
        initialCorrectEntryId={resolvedSearch.correctEntry ?? null}
        initialRequestId={resolvedSearch.requestId ?? null}
      />
    </ClinicShell>
  );
}
