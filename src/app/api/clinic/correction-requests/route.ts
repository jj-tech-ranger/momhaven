import {
  AuditOutcome,
  GrantState,
  GrantTargetType,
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
import { formatDateOnly } from "@/lib/pregnancy";

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const requests = await runAuditedTransaction(async (tx) => {
      const activeGrants = await tx.recordAccessGrant.findMany({
        where: {
          clinicId,
          currentState: GrantState.ACTIVE,
          relationship: { currentState: RelationshipState.APPROVED },
        },
        select: {
          targetType: true,
          pregnancyId: true,
          childId: true,
        },
      });

      const grantedPregnancyIds = new Set<string>();
      const grantedChildIds = new Set<string>();
      for (const grant of activeGrants) {
        if (grant.targetType === GrantTargetType.PREGNANCY && grant.pregnancyId) {
          grantedPregnancyIds.add(grant.pregnancyId);
        } else if (grant.targetType === GrantTargetType.CHILD && grant.childId) {
          grantedChildIds.add(grant.childId);
        }
      }

      const rows = await tx.correctionRequest.findMany({
        where: { responsibleClinicId: clinicId },
        orderBy: { createdAt: "desc" },
        include: {
          mother: { select: { fullName: true } },
          targetEntry: {
            select: {
              id: true,
              recordType: true,
              targetType: true,
              targetId: true,
              eventDate: true,
            },
          },
          resolvedByStaff: { select: { fullName: true } },
        },
      });

      const visible = rows
        .filter((row) => {
          if (row.targetEntry.targetType === GrantTargetType.PREGNANCY) {
            return grantedPregnancyIds.has(row.targetEntry.targetId);
          }
          return grantedChildIds.has(row.targetEntry.targetId);
        })
        .map((row) => ({
          id: row.id,
          motherId: row.motherId,
          motherName: row.mother.fullName,
          targetEntryId: row.targetEntryId,
          targetRecordType: row.targetEntry.recordType,
          targetType: row.targetEntry.targetType,
          targetId: row.targetEntry.targetId,
          targetEventDate: row.targetEntry.eventDate
            ? formatDateOnly(row.targetEntry.eventDate)
            : null,
          note: row.note,
          status: row.status,
          linkedCorrectionEntryId: row.linkedCorrectionEntryId,
          resolvedByName: row.resolvedByStaff?.fullName ?? null,
          createdAt: row.createdAt.toISOString(),
          resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
        }));

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_CORRECTION_REQUESTS_LIST",
          targetType: "CLINIC_FACILITY",
          targetId: clinicId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return visible;
    });

    return jsonOk({ requests });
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
