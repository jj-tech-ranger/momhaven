import {
  AuditOutcome,
  ChildSex,
  GrantTargetType,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth-guard";
import {
  computeEffectiveChildState,
  computeElapsedAge,
} from "@/lib/child";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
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

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request, [
    UserRole.HEALTHCARE_WORKER,
    UserRole.CLINIC_ACCOUNT_HOLDER,
  ]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const { id } = await context.params;
  const faultHeader = request.headers.get("x-test-fault-secret");

  if (!isValidUuid(id)) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: GrantTargetType.CHILD,
    targetId: id,
  });

  if (!grant) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: auth.user.role,
            clinicId,
            actionType: "CLINIC_CHILD_VIEW",
            targetType: "CHILD",
            targetId: id,
            outcome: AuditOutcome.DENIED,
          },
          faultHeader,
        );
      });
    } catch (error: unknown) {
      if (error instanceof AuditWriteError) {
        return jsonError(
          "AUDIT_WRITE_FAILED",
          "This record could not be opened right now. Please try again.",
          500,
        );
      }
      throw error;
    }

    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  try {
    const data = await runAuditedTransaction(async (tx) => {
      // Strictly child-scoped query (AC-21): NEVER include birthReports, delivery data, exposedInfantEids, or reminderPreferences
      const child = await tx.childProfile.findUnique({
        where: { id },
        include: {
          mother: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              user: { select: { email: true } },
            },
          },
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
            orderBy: [
              { dateGiven: "asc" },
              { entry: { entryTimestamp: "asc" } },
            ],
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
            orderBy: [
              { measuredDate: "asc" },
              { entry: { entryTimestamp: "asc" } },
            ],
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
          childPostnatalVisits: {
            orderBy: [
              { visitDate: "desc" },
              { entry: { entryTimestamp: "desc" } },
            ],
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
        return null;
      }

      const correctionRequests = await tx.correctionRequest.findMany({
        where: {
          responsibleClinicId: clinicId,
          targetEntry: {
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
          },
        },
        orderBy: { createdAt: "desc" },
        include: {
          targetEntry: { select: { id: true, recordType: true } },
          resolvedByStaff: { select: { fullName: true } },
        },
      });

      const currentProfile =
        child.profileEntries.find((entry) => entry.isCurrent) ??
        child.profileEntries[0] ??
        null;

      const dobIso = currentProfile
        ? formatDateOnly(currentProfile.dateOfBirth)
        : formatDateOnly(child.createdAt);

      const effectiveState = computeEffectiveChildState(
        child.currentState,
        dobIso,
      );
      const elapsedAge = computeElapsedAge(dobIso, todayInNairobi());

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId,
          actionType: "CLINIC_CHILD_VIEW",
          targetType: "CHILD",
          targetId: child.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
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
        mother: {
          id: child.mother.id,
          fullName: child.mother.fullName,
          email: child.mother.user.email,
          phone: child.mother.phone,
        },
        lifecycleHistory: child.lifecycleHistory.map((item) => ({
          id: item.id,
          entryId: item.entryId,
          state: item.state,
          effectiveDate: formatDateOnly(item.effectiveDate),
          isCurrent: item.isCurrent,
          origin: item.entry?.origin ?? null,
          creatingClinicId: item.entry?.creatingClinicId ?? null,
          authorName: item.entry
            ? resolveAuthorName(item.entry.authorUser)
            : null,
          clinicName: item.entry?.creatingClinic?.name ?? null,
          verificationStatus: item.entry
            ? deriveVerificationStatus(
                item.entry.origin,
                item.entry.verificationEvent !== null,
              )
            : null,
          changedAt: item.changedAt.toISOString(),
        })),
        immunizations: child.immunizationAdministrations.map((imm) => ({
          id: imm.id,
          entryId: imm.entryId,
          antigen: imm.antigen,
          doseLabel: imm.doseLabel,
          dateGiven: formatDateOnly(imm.dateGiven),
          nextVisitDate: imm.nextVisitDate
            ? formatDateOnly(imm.nextVisitDate)
            : null,
          isCurrent: imm.isCurrent,
          origin: imm.entry.origin,
          creatingClinicId: imm.entry.creatingClinicId,
          authorName: resolveAuthorName(imm.entry.authorUser),
          clinicName: imm.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            imm.entry.origin,
            imm.entry.verificationEvent !== null,
          ),
          verifiedBy:
            imm.entry.verificationEvent?.verifierStaff.fullName ?? null,
          predecessorEntryId: imm.entry.predecessorEntryId,
          correctionReason: imm.entry.correctionReason,
          entryTimestamp: imm.entry.entryTimestamp.toISOString(),
        })),
        growthMeasurements: child.growthMeasurements.map((m) => {
          const measuredIso = formatDateOnly(m.measuredDate);
          const ageAtMeasurement = computeElapsedAge(dobIso, measuredIso);
          return {
            id: m.id,
            entryId: m.entryId,
            measuredDate: measuredIso,
            completedMonthsAtMeasurement:
              ageAtMeasurement.totalCompletedMonths,
            elapsedAgeLabel: ageAtMeasurement.label,
            weightKg: m.weightKg !== null ? Number(m.weightKg) : null,
            lengthHeightCm:
              m.lengthHeightCm !== null ? Number(m.lengthHeightCm) : null,
            isCurrent: m.isCurrent,
            origin: m.entry.origin,
            creatingClinicId: m.entry.creatingClinicId,
            authorName: resolveAuthorName(m.entry.authorUser),
            clinicName: m.entry.creatingClinic?.name ?? null,
            verificationStatus: deriveVerificationStatus(
              m.entry.origin,
              m.entry.verificationEvent !== null,
            ),
            verifiedBy:
              m.entry.verificationEvent?.verifierStaff.fullName ?? null,
            predecessorEntryId: m.entry.predecessorEntryId,
            correctionReason: m.entry.correctionReason,
            entryTimestamp: m.entry.entryTimestamp.toISOString(),
          };
        }),
        childPostnatalVisits: child.childPostnatalVisits.map((v) => ({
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
          nextVisitDate: v.nextVisitDate
            ? formatDateOnly(v.nextVisitDate)
            : null,
          origin: v.entry.origin,
          creatingClinicId: v.entry.creatingClinicId,
          authorName: resolveAuthorName(v.entry.authorUser),
          clinicName: v.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            v.entry.origin,
            v.entry.verificationEvent !== null,
          ),
          verifiedBy: v.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            v.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: v.entry.predecessorEntryId,
          correctionReason: v.entry.correctionReason,
          entryTimestamp: v.entry.entryTimestamp.toISOString(),
        })),
        correctionRequests: correctionRequests.map((req) => ({
          id: req.id,
          targetEntryId: req.targetEntryId,
          targetRecordType: req.targetEntry.recordType,
          note: req.note,
          status: req.status,
          linkedCorrectionEntryId: req.linkedCorrectionEntryId,
          resolvedByName: req.resolvedByStaff?.fullName ?? null,
          createdAt: req.createdAt.toISOString(),
          resolvedAt: req.resolvedAt ? req.resolvedAt.toISOString() : null,
        })),
      };
    });

    if (!data) {
      return jsonError("FORBIDDEN", "You do not have access to this.", 403);
    }

    return jsonOk(data);
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "This record could not be opened right now. Please try again.",
        500,
      );
    }
    throw error;
  }
}
