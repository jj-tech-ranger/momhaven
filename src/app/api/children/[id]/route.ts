import { ChildSex, UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import {
  computeEffectiveChildState,
  computeElapsedAge,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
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
  });
}
