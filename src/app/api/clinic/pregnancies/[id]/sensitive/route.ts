import {
  AuditOutcome,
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
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import type {
  IpvDisclosureStatus,
  IpvEncounterContext,
  SerologyResultOption,
  SerologyTimepoint,
  ViralLoadStage,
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

// Strictly HEALTHCARE_WORKER only (403 for CLINIC_ACCOUNT_HOLDER and MOTHER)
export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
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
    targetType: GrantTargetType.PREGNANCY,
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
            actionType: "CLINIC_SENSITIVE_PREGNANCY_VIEWED",
            targetType: "PREGNANCY",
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
      const episode = await tx.pregnancyEpisode.findUnique({
        where: { id },
        select: {
          id: true,
          serologyFollowups: {
            orderBy: [
              { testDate: "desc" },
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
                    include: {
                      verifierStaff: { select: { fullName: true } },
                    },
                  },
                },
              },
            },
          },
          confidentialIpvAssessments: {
            orderBy: [
              { assessmentDate: "desc" },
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
                    include: {
                      verifierStaff: { select: { fullName: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!episode) {
        return null;
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId,
          actionType: "CLINIC_SENSITIVE_PREGNANCY_VIEWED",
          targetType: "PREGNANCY",
          targetId: episode.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        serologyFollowups: episode.serologyFollowups.map((s) => ({
          id: s.id,
          entryId: s.entryId,
          pregnancyId: s.pregnancyId,
          isCurrent: s.isCurrent,
          timepoint: s.timepoint as SerologyTimepoint,
          testDate: formatDateOnly(s.testDate),
          hivResult: (s.hivResult as SerologyResultOption | null) ?? null,
          syphilisResult:
            (s.syphilisResult as SerologyResultOption | null) ?? null,
          hepatitisBResult:
            (s.hepatitisBResult as SerologyResultOption | null) ?? null,
          prepEligibilityAssessed: s.prepEligibilityAssessed,
          dateTestedPositive: s.dateTestedPositive
            ? formatDateOnly(s.dateTestedPositive)
            : null,
          dateArtInitiated: s.dateArtInitiated
            ? formatDateOnly(s.dateArtInitiated)
            : null,
          artRegimen: s.artRegimen,
          viralLoadStage: (s.viralLoadStage as ViralLoadStage | null) ?? null,
          viralLoadDate: s.viralLoadDate
            ? formatDateOnly(s.viralLoadDate)
            : null,
          viralLoadResult: s.viralLoadResult,
          infantFeedingCounselled: s.infantFeedingCounselled,
          exclusiveBfCounselled: s.exclusiveBfCounselled,
          earlyInitiationCounselled: s.earlyInitiationCounselled,
          notes: s.notes,
          origin: s.entry.origin,
          creatingClinicId: s.entry.creatingClinicId,
          authorName: resolveAuthorName(s.entry.authorUser),
          clinicName: s.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            s.entry.origin,
            s.entry.verificationEvent !== null,
          ),
          verifiedBy: s.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            s.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: s.entry.predecessorEntryId,
          correctionReason: s.entry.correctionReason,
          entryTimestamp: s.entry.entryTimestamp.toISOString(),
        })),
        confidentialIpvAssessments: episode.confidentialIpvAssessments.map(
          (a) => ({
            id: a.id,
            entryId: a.entryId,
            pregnancyId: a.pregnancyId,
            isCurrent: a.isCurrent,
            encounterContext: a.encounterContext as IpvEncounterContext,
            contactNumber: a.contactNumber,
            assessmentDate: formatDateOnly(a.assessmentDate),
            screeningDone: a.screeningDone,
            disclosureStatus: a.disclosureStatus as IpvDisclosureStatus,
            safetyPlanDiscussed: a.safetyPlanDiscussed,
            referralOffered: a.referralOffered,
            referralDetails: a.referralDetails,
            clinicianNotes: a.clinicianNotes,
            origin: a.entry.origin,
            creatingClinicId: a.entry.creatingClinicId,
            authorName: resolveAuthorName(a.entry.authorUser),
            clinicName: a.entry.creatingClinic?.name ?? null,
            verificationStatus: deriveVerificationStatus(
              a.entry.origin,
              a.entry.verificationEvent !== null,
            ),
            verifiedBy:
              a.entry.verificationEvent?.verifierStaff.fullName ?? null,
            verifiedAt:
              a.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
            predecessorEntryId: a.entry.predecessorEntryId,
            correctionReason: a.entry.correctionReason,
            entryTimestamp: a.entry.entryTimestamp.toISOString(),
          }),
        ),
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
