import {
  AuditOutcome,
  StaffLoginStatus,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ staffId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.CLINIC_ACCOUNT_HOLDER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const { staffId } = await context.params;
  if (!isValidUuid(staffId)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const staff = await prisma.clinicStaffIdentity.findFirst({
    where: {
      id: staffId,
      clinicId,
    },
    select: {
      id: true,
      userId: true,
      isActive: true,
      removedAt: true,
    },
  });

  if (!staff) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (!staff.isActive || staff.removedAt !== null) {
    return jsonError(
      "STAFF_ALREADY_REMOVED",
      "This staff login has already been removed.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    await runAuditedTransaction(async (tx) => {
      await tx.clinicStaffIdentity.update({
        where: { id: staff.id },
        data: {
          isActive: false,
          removedAt: now,
        },
      });

      await tx.userAccount.update({
        where: { id: staff.userId },
        data: {
          isActive: false,
        },
      });

      await tx.userSession.updateMany({
        where: {
          userId: staff.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      await tx.staffLoginStatusHistory.create({
        data: {
          staffId: staff.id,
          changedByUserId: auth.user.userId,
          status: StaffLoginStatus.REMOVED,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.CLINIC_ACCOUNT_HOLDER,
          clinicId,
          actionType: "CLINIC_STAFF_REMOVE",
          targetType: "CLINIC_STAFF_IDENTITY",
          targetId: staff.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );
    });

    return jsonOk({ removed: true, staffId: staff.id });
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "INTERNAL_ERROR",
        "We could not complete your request right now.",
        500,
      );
    }
    throw error;
  }
}
