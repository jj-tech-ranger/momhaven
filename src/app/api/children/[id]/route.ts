import { ChildSex, UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import {
  computeEffectiveChildState,
  computeElapsedAge,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
import {
  type ChildGeneralCondition,
  type PostnatalVisitTiming,
  parsePretermSupplements,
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

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const child = await prisma.childProfile.findFirst({
    where: { id, motherId },
    include: {
      profileEntries: {
        orderBy: { entry: { entryTimestamp: "desc" } },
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
      lifecycleHistory: {
        orderBy: { changedAt: "asc" },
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
    return jsonError("NOT_FOUND", "This record is not available.", 404);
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

  const immunizations = child.immunizationAdministrations.map((imm) => ({
    id: imm.id,
    entryId: imm.entryId,
    antigen: imm.antigen,
    doseLabel: imm.doseLabel,
    dateGiven: formatDateOnly(imm.dateGiven),
    nextVisitDate: imm.nextVisitDate ? formatDateOnly(imm.nextVisitDate) : null,
    isCurrent: imm.isCurrent,
    origin: imm.entry.origin,
    authorName: resolveAuthorName(imm.entry.authorUser),
    clinicName: imm.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      imm.entry.origin,
      imm.entry.verificationEvent !== null,
    ),
    verifiedBy: imm.entry.verificationEvent?.verifierStaff.fullName ?? null,
    predecessorEntryId: imm.entry.predecessorEntryId,
    correctionReason: imm.entry.correctionReason,
    entryTimestamp: imm.entry.entryTimestamp.toISOString(),
  }));

  const growthMeasurements = child.growthMeasurements.map((m) => {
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
      origin: m.entry.origin,
      authorName: resolveAuthorName(m.entry.authorUser),
      clinicName: m.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        m.entry.origin,
        m.entry.verificationEvent !== null,
      ),
      verifiedBy: m.entry.verificationEvent?.verifierStaff.fullName ?? null,
      predecessorEntryId: m.entry.predecessorEntryId,
      correctionReason: m.entry.correctionReason,
      entryTimestamp: m.entry.entryTimestamp.toISOString(),
    };
  });

  const childPostnatalVisits = child.childPostnatalVisits.map((v) => ({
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

  return jsonOk({
    child: {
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
      elapsedAge,
      createdAt: child.createdAt.toISOString(),
    },
    lifecycleHistory: child.lifecycleHistory.map((item) => ({
      id: item.id,
      state: item.state,
      effectiveDate: formatDateOnly(item.effectiveDate),
      isCurrent: item.isCurrent,
      changedAt: item.changedAt.toISOString(),
    })),
    immunizations,
    growthMeasurements,
    childPostnatalVisits,
  });
}
