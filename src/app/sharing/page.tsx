import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import {
  MotherSharingClient,
  type ApprovedClinicOption,
  type SerializedGrantItem,
  type ShareableTargetOption,
} from "@/components/MotherSharingClient";
import { RelationshipState, UserRole } from "@/generated/prisma/client";
import { SHARING_NOTICE_VERSION } from "@/lib/clinic-access";
import { en } from "@/lib/i18n";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherSharingPage() {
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

  const [approvedRelationships, pregnancies, children, grantRows] =
    await Promise.all([
      prisma.clinicRelationship.findMany({
        where: {
          motherId,
          currentState: RelationshipState.APPROVED,
        },
        orderBy: { decidedAt: "desc" },
        include: {
          clinic: {
            select: {
              id: true,
              name: true,
              locationSummary: true,
            },
          },
        },
      }),
      prisma.pregnancyEpisode.findMany({
        where: { motherId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          currentState: true,
          createdAt: true,
        },
      }),
      prisma.childProfile.findMany({
        where: { motherId },
        orderBy: { createdAt: "desc" },
        include: {
          profileEntries: {
            where: { isCurrent: true },
            take: 1,
            select: {
              fullName: true,
              dateOfBirth: true,
            },
          },
        },
      }),
      prisma.recordAccessGrant.findMany({
        where: { motherId },
        orderBy: { grantedAt: "desc" },
        include: {
          clinic: { select: { name: true } },
        },
      }),
    ]);

  const approvedClinics: ApprovedClinicOption[] = approvedRelationships.map(
    (rel) => ({
      relationshipId: rel.id,
      clinicId: rel.clinic.id,
      clinicName: rel.clinic.name,
      locationSummary: rel.clinic.locationSummary,
    }),
  );

  const pregnancyLabels = new Map<string, string>();
  const pregnancyTargets: ShareableTargetOption[] = pregnancies.map(
    (episode) => {
      const label = `${en.sharing.pregnancyOptionPrefix} · ${en.pregnancy.states[episode.currentState]} (${formatDateOnly(episode.createdAt)})`;
      pregnancyLabels.set(episode.id, label);
      return {
        targetType: "PREGNANCY",
        targetId: episode.id,
        label,
      };
    },
  );

  const childLabels = new Map<string, string>();
  const childTargets: ShareableTargetOption[] = children.map((child) => {
    const entry = child.profileEntries[0];
    const displayName = entry?.fullName?.trim()
      ? entry.fullName.trim()
      : entry?.dateOfBirth
        ? `${en.sharing.childOptionPrefix} (${formatDateOnly(entry.dateOfBirth)})`
        : en.sharing.childOptionPrefix;
    const label = `${en.sharing.childOptionPrefix} · ${displayName}`;
    childLabels.set(child.id, label);
    return {
      targetType: "CHILD",
      targetId: child.id,
      label,
    };
  });

  const targets: ShareableTargetOption[] = [
    ...pregnancyTargets,
    ...childTargets,
  ];

  const grants: SerializedGrantItem[] = grantRows.map((grant) => {
    const targetLabel =
      grant.targetType === "PREGNANCY" && grant.pregnancyId
        ? pregnancyLabels.get(grant.pregnancyId) ??
          en.sharing.pregnancyOptionPrefix
        : grant.childId
          ? childLabels.get(grant.childId) ?? en.sharing.childOptionPrefix
          : en.sharing.childOptionPrefix;

    return {
      id: grant.id,
      clinicName: grant.clinic.name,
      targetType: grant.targetType,
      targetLabel,
      currentState: grant.currentState,
      grantedAt: formatDateOnly(grant.grantedAt),
      revokedAt: grant.revokedAt ? formatDateOnly(grant.revokedAt) : null,
    };
  });

  return (
    <MotherShell activeTab="profile">
      <MotherSharingClient
        approvedClinics={approvedClinics}
        targets={targets}
        grants={grants}
        sharingNoticeVersion={SHARING_NOTICE_VERSION}
      />
    </MotherShell>
  );
}
