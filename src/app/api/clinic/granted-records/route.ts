import {
  AuditOutcome,
  ChildSex,
  GrantState,
  GrantTargetType,
  RecordOrigin,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth-guard";
import { computeEffectiveChildState } from "@/lib/child";
import {
  computeEstimateFromDatingEntries,
  formatDateOnly,
} from "@/lib/pregnancy";

export async function GET(request: Request) {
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

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const grants = await tx.recordAccessGrant.findMany({
        where: {
          clinicId,
          currentState: GrantState.ACTIVE,
          relationship: {
            currentState: RelationshipState.APPROVED,
          },
        },
        orderBy: { grantedAt: "desc" },
        include: {
          mother: { select: { fullName: true } },
          pregnancy: {
            include: {
              datingEntries: {
                where: { isCurrent: true },
                include: {
                  entry: {
                    include: {
                      creatingClinic: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
          child: {
            include: {
              profileEntries: {
                where: { isCurrent: true },
                take: 1,
              },
            },
          },
        },
      });

      const pregnancies = grants.flatMap((grant) => {
        if (
          grant.targetType !== GrantTargetType.PREGNANCY ||
          !grant.pregnancy
        ) {
          return [];
        }

        const estimate = computeEstimateFromDatingEntries(
          grant.pregnancy.currentState,
          grant.pregnancy.datingEntries,
        );

        const preferredDating =
          grant.pregnancy.datingEntries.find(
            (d) =>
              d.entry.origin === RecordOrigin.CLINIC_RECORDED &&
              (d.lmpDate !== null || d.eddDate !== null),
          ) ??
          grant.pregnancy.datingEntries[0] ??
          null;

        return [
          {
            grantId: grant.id,
            pregnancyId: grant.pregnancy.id,
            motherName: grant.mother.fullName,
            currentState: grant.pregnancy.currentState,
            grantedAt: grant.grantedAt.toISOString(),
            activeDatingSummary: {
              lmpDate: preferredDating?.lmpDate
                ? formatDateOnly(preferredDating.lmpDate)
                : null,
              eddDate: preferredDating?.eddDate
                ? formatDateOnly(preferredDating.eddDate)
                : null,
              gestationalEstimate: estimate,
            },
          },
        ];
      });

      const children = grants.flatMap((grant) => {
        if (grant.targetType !== GrantTargetType.CHILD || !grant.child) {
          return [];
        }

        const currentProfile = grant.child.profileEntries[0] ?? null;
        const dobIso = currentProfile
          ? formatDateOnly(currentProfile.dateOfBirth)
          : formatDateOnly(grant.child.createdAt);

        return [
          {
            grantId: grant.id,
            childId: grant.child.id,
            motherName: grant.mother.fullName,
            childName: currentProfile?.fullName ?? null,
            sex: currentProfile?.sex ?? ChildSex.UNSPECIFIED,
            dateOfBirth: dobIso,
            effectiveState: computeEffectiveChildState(
              grant.child.currentState,
              dobIso,
            ),
            grantedAt: grant.grantedAt.toISOString(),
          },
        ];
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId,
          actionType: "CLINIC_GRANTED_RECORDS_LIST",
          targetType: "CLINIC_FACILITY",
          targetId: clinicId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return { pregnancies, children };
    });

    return jsonOk(result);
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
