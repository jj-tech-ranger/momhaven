import {
  AuditOutcome,
  CorrectionRequestState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { systemClock } from "@/lib/clock";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  const staffId = auth.user.staffId;
  if (!clinicId || !staffId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const reqRow = await prisma.correctionRequest.findFirst({
    where: {
      id,
      responsibleClinicId: clinicId,
    },
    include: {
      targetEntry: {
        select: {
          targetType: true,
          targetId: true,
        },
      },
    },
  });

  if (!reqRow) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (reqRow.status !== CorrectionRequestState.OPEN) {
    return jsonError(
      "CORRECTION_REQUEST_RESOLVED",
      "This correction request has already been resolved.",
      409,
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: reqRow.targetEntry.targetType,
    targetId: reqRow.targetEntry.targetId,
  });

  if (!grant) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CORRECTION_REQUEST_DECLINE",
            targetType: "CORRECTION_REQUEST",
            targetId: reqRow.id,
            outcome: AuditOutcome.DENIED,
          },
          faultHeader,
        );
      });
    } catch (error: unknown) {
      if (error instanceof AuditWriteError) {
        return jsonError(
          "AUDIT_WRITE_FAILED",
          "Nothing was saved. Please try again.",
          500,
        );
      }
      throw error;
    }

    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const now = systemClock.now();

  try {
    const correctionRequest = await runAuditedTransaction(async (tx) => {
      const updated = await tx.correctionRequest.update({
        where: { id: reqRow.id },
        data: {
          status: CorrectionRequestState.DECLINED,
          resolvedByStaffId: staffId,
          resolvedAt: now,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CORRECTION_REQUEST_DECLINE",
          targetType: "CORRECTION_REQUEST",
          targetId: updated.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: updated.id,
        targetEntryId: updated.targetEntryId,
        status: updated.status,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      };
    });

    return jsonOk({ correctionRequest });
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "Nothing was saved. Please try again.",
        500,
      );
    }
    throw error;
  }
}
