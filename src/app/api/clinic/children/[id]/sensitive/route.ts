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
  EidResult,
  EidRiskCategory,
  EidTestMilestone,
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
            actionType: "CLINIC_SENSITIVE_CHILD_VIEWED",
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
      const child = await tx.childProfile.findUnique({
        where: { id },
        select: {
          id: true,
          exposedInfantEids: {
            orderBy: [
              { sampleDate: "desc" },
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

      if (!child) {
        return null;
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId,
          actionType: "CLINIC_SENSITIVE_CHILD_VIEWED",
          targetType: "CHILD",
          targetId: child.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        exposedInfantEids: child.exposedInfantEids.map((e) => ({
          id: e.id,
          entryId: e.entryId,
          childId: e.childId,
          isCurrent: e.isCurrent,
          testMilestone: e.testMilestone as EidTestMilestone,
          sampleDate: formatDateOnly(e.sampleDate),
          result: e.result as EidResult,
          riskCategory: (e.riskCategory as EidRiskCategory | null) ?? null,
          arvProphylaxisRegimen: e.arvProphylaxisRegimen,
          ctxProphylaxisStarted: e.ctxProphylaxisStarted,
          hepBBirthDoseGiven: e.hepBBirthDoseGiven,
          hepBImmunoglobulinGiven: e.hepBImmunoglobulinGiven,
          notes: e.notes,
          origin: e.entry.origin,
          creatingClinicId: e.entry.creatingClinicId,
          authorName: resolveAuthorName(e.entry.authorUser),
          clinicName: e.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            e.entry.origin,
            e.entry.verificationEvent !== null,
          ),
          verifiedBy: e.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            e.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: e.entry.predecessorEntryId,
          correctionReason: e.entry.correctionReason,
          entryTimestamp: e.entry.entryTimestamp.toISOString(),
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
