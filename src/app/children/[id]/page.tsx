import { notFound, redirect } from "next/navigation";
import {
  ChildDetailClient,
  type SerializedChildImmunization,
  type SerializedChildLifecycleItem,
  type SerializedChildOverview,
} from "@/components/ChildDetailClient";
import type { GrowthPlotPoint } from "@/components/GrowthPlot";
import { MotherShell } from "@/components/MotherShell";
import { ChildSex, UserRole } from "@/generated/prisma/client";
import {
  computeEffectiveChildState,
  computeElapsedAge,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
import {
  type ChildGeneralCondition,
  type PostnatalVisitTiming,
  parsePretermSupplements,
  type SerializedChildPostnatalVisit,
  type SickleCellResult,
  type UmbilicalCordStatus,
} from "@/lib/phase3-handbook";
import {
  deriveVerificationStatus,
  formatDateOnly,
  isValidUuid,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

interface ChildDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ChildDetailPage({
  params,
}: ChildDetailPageProps) {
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

  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const child = await prisma.childProfile.findFirst({
    where: { id, motherId },
    include: {
      profileEntries: {
        orderBy: { entry: { entryTimestamp: "desc" } },
      },
      lifecycleHistory: {
        orderBy: { changedAt: "asc" },
        include: {
          entry: {
            include: {
              authorUser: {
                select: {
                  email: true,
                  mother: { select: { fullName: true } },
                  clinicStaffIdentity: { select: { fullName: true } },
                  clinicFacility: { select: { name: true } },
                },
              },
              creatingClinic: { select: { name: true } },
              verificationEvent: {
                include: { verifierStaff: { select: { fullName: true } } },
              },
            },
          },
        },
      },
      immunizationAdministrations: {
        orderBy: [{ dateGiven: "asc" }, { entry: { entryTimestamp: "asc" } }],
        include: {
          entry: {
            include: {
              authorUser: {
                select: {
                  email: true,
                  mother: { select: { fullName: true } },
                  clinicStaffIdentity: { select: { fullName: true } },
                  clinicFacility: { select: { name: true } },
                },
              },
              creatingClinic: { select: { name: true } },
              verificationEvent: {
                include: { verifierStaff: { select: { fullName: true } } },
              },
            },
          },
        },
      },
      growthMeasurements: {
        orderBy: [{ measuredDate: "asc" }, { entry: { entryTimestamp: "asc" } }],
        include: {
          entry: {
            include: {
              authorUser: {
                select: {
                  email: true,
                  mother: { select: { fullName: true } },
                  clinicStaffIdentity: { select: { fullName: true } },
                  clinicFacility: { select: { name: true } },
                },
              },
              creatingClinic: { select: { name: true } },
              verificationEvent: {
                include: { verifierStaff: { select: { fullName: true } } },
              },
            },
          },
        },
      },
      // NEVER include exposedInfantEids in general child overview
      childPostnatalVisits: {
        orderBy: [{ visitDate: "desc" }, { entry: { entryTimestamp: "desc" } }],
        include: {
          entry: {
            include: {
              authorUser: {
                select: {
                  email: true,
                  mother: { select: { fullName: true } },
                  clinicStaffIdentity: { select: { fullName: true } },
                  clinicFacility: { select: { name: true } },
                },
              },
              creatingClinic: { select: { name: true } },
              verificationEvent: {
                include: { verifierStaff: { select: { fullName: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!child) {
    notFound();
  }

  const currentProfile =
    child.profileEntries.find((entry) => entry.isCurrent) ??
    child.profileEntries[0] ??
    null;

  const dobIso = currentProfile
    ? formatDateOnly(currentProfile.dateOfBirth)
    : formatDateOnly(child.createdAt);

  const effectiveState = computeEffectiveChildState(child.currentState, dobIso);
  const elapsedAge = computeElapsedAge(dobIso, todayInNairobi());

  const serializedChild: SerializedChildOverview = {
    id: child.id,
    storedState: child.currentState,
    effectiveState,
    fullName: currentProfile?.fullName ?? null,
    sex: currentProfile?.sex ?? ChildSex.UNSPECIFIED,
    dateOfBirth: dobIso,
    dateFirstSeen: currentProfile?.dateFirstSeen
      ? formatDateOnly(currentProfile.dateFirstSeen)
      : null,
    birthWeightG: currentProfile?.birthWeightG ?? null,
    birthLengthCm:
      currentProfile?.birthLengthCm !== null &&
      currentProfile?.birthLengthCm !== undefined
        ? Number(currentProfile.birthLengthCm)
        : null,
    elapsedAgeLabel: elapsedAge.label,
  };

  const lifecycleHistory: SerializedChildLifecycleItem[] =
    child.lifecycleHistory.map((item) => ({
      id: item.id,
      entryId: item.entryId,
      state: item.state,
      effectiveDate: formatDateOnly(item.effectiveDate),
      isCurrent: item.isCurrent,
      origin: item.entry?.origin ?? null,
      authorName: item.entry ? resolveAuthorName(item.entry.authorUser) : null,
      clinicName: item.entry?.creatingClinic?.name ?? null,
      verificationStatus: item.entry
        ? deriveVerificationStatus(
            item.entry.origin,
            item.entry.verificationEvent !== null,
          )
        : null,
    }));

  const immunizations: SerializedChildImmunization[] =
    child.immunizationAdministrations.map((imm) => ({
      id: imm.id,
      entryId: imm.entryId,
      antigen: imm.antigen,
      doseLabel: imm.doseLabel,
      dateGiven: formatDateOnly(imm.dateGiven),
      nextVisitDate: imm.nextVisitDate
        ? formatDateOnly(imm.nextVisitDate)
        : null,
      isCurrent: imm.isCurrent,
      predecessorEntryId: imm.entry.predecessorEntryId,
      correctionReason: imm.entry.correctionReason,
      origin: imm.entry.origin,
      authorName: resolveAuthorName(imm.entry.authorUser),
      clinicName: imm.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        imm.entry.origin,
        imm.entry.verificationEvent !== null,
      ),
    }));

  const growthMeasurements: GrowthPlotPoint[] = child.growthMeasurements.map(
    (m) => {
      const measuredIso = formatDateOnly(m.measuredDate);
      const ageAtMeasurement = computeElapsedAge(dobIso, measuredIso);

      return {
        id: m.id,
        entryId: m.entryId,
        measuredDate: measuredIso,
        completedMonthsAtMeasurement: ageAtMeasurement.totalCompletedMonths,
        elapsedAgeLabel: ageAtMeasurement.label,
        weightKg: m.weightKg !== null ? Number(m.weightKg) : null,
        lengthHeightCm:
          m.lengthHeightCm !== null ? Number(m.lengthHeightCm) : null,
        isCurrent: m.isCurrent,
        predecessorEntryId: m.entry.predecessorEntryId,
        correctionReason: m.entry.correctionReason,
        origin: m.entry.origin,
        authorName: resolveAuthorName(m.entry.authorUser),
        clinicName: m.entry.creatingClinic?.name ?? null,
        verificationStatus: deriveVerificationStatus(
          m.entry.origin,
          m.entry.verificationEvent !== null,
        ),
      };
    },
  );

  const childPostnatalVisits: SerializedChildPostnatalVisit[] =
    child.childPostnatalVisits.map((v) => ({
      id: v.id,
      entryId: v.entryId,
      childId: v.childId,
      isCurrent: v.isCurrent,
      visitTiming: v.visitTiming as PostnatalVisitTiming,
      visitDate: formatDateOnly(v.visitDate),
      generalCondition:
        (v.generalCondition as ChildGeneralCondition | null) ?? null,
      temperatureC: v.temperatureC !== null ? Number(v.temperatureC) : null,
      respiratoryRate: v.respiratoryRate,
      oxygenSaturationPct: v.oxygenSaturationPct,
      pallorPresent: v.pallorPresent,
      jaundicePresent: v.jaundicePresent,
      dehydrationPresent: v.dehydrationPresent,
      wetDiapersPerDay: v.wetDiapersPerDay,
      exclusiveBreastfeeding: v.exclusiveBreastfeeding,
      bfPositioningCorrect: v.bfPositioningCorrect,
      bfAttachmentGood: v.bfAttachmentGood,
      unableToBreastfeed: v.unableToBreastfeed,
      otherFeedsBefore6Mo: v.otherFeedsBefore6Mo,
      umbilicalCordStatus:
        (v.umbilicalCordStatus as UmbilicalCordStatus | null) ?? null,
      sleepProblems: v.sleepProblems,
      irritable: v.irritable,
      lethargy: v.lethargy,
      immunizationStarted: v.immunizationStarted,
      pretermSupplements: parsePretermSupplements(v.pretermSupplements),
      sickleCellScreening:
        (v.sickleCellScreening as SickleCellResult | null) ?? null,
      clinicalNotes: v.clinicalNotes,
      nextVisitDate: v.nextVisitDate ? formatDateOnly(v.nextVisitDate) : null,
      origin: v.entry.origin,
      creatingClinicId: v.entry.creatingClinicId,
      authorName: resolveAuthorName(v.entry.authorUser),
      clinicName: v.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        v.entry.origin,
        v.entry.verificationEvent !== null,
      ),
      verifiedBy: v.entry.verificationEvent?.verifierStaff.fullName ?? null,
      verifiedAt: v.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
      predecessorEntryId: v.entry.predecessorEntryId,
      correctionReason: v.entry.correctionReason,
      entryTimestamp: v.entry.entryTimestamp.toISOString(),
    }));

  return (
    <MotherShell activeTab="journey">
      <ChildDetailClient
        child={serializedChild}
        lifecycleHistory={lifecycleHistory}
        immunizations={immunizations}
        growthMeasurements={growthMeasurements}
        childPostnatalVisits={childPostnatalVisits}
      />
    </MotherShell>
  );
}
