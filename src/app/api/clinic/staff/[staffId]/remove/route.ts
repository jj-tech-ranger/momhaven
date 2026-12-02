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

class StaffRemovalError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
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
      isDesignatedVerifier: true,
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
      const currentStaff = await tx.clinicStaffIdentity.findFirst({
        where: {
          id: staff.id,
          clinicId,
        },
        select: {
          id: true,
          userId: true,
          isActive: true,
          removedAt: true,
          isDesignatedVerifier: true,
        },
      });

      if (
        !currentStaff ||
        !currentStaff.isActive ||
        currentStaff.removedAt !== null
      ) {
        throw new StaffRemovalError(
          "STAFF_ALREADY_REMOVED",
          "This staff login has already been removed.",
          409,
        );
      }

      if (currentStaff.isDesignatedVerifier) {
        const otherActiveStaffCount = await tx.clinicStaffIdentity.count({
          where: {
            clinicId,
            isActive: true,
            removedAt: null,
            id: { not: currentStaff.id },
          },
        });

        if (otherActiveStaffCount > 0) {
          throw new StaffRemovalError(
            "ACTIVE_DESIGNATED_VERIFIER",
            "Assign another active staff member as your clinic's designated verifier before removing this login.",
            409,
          );
        }
      }

      await tx.clinicStaffIdentity.update({
        where: { id: currentStaff.id },
        data: {
          isActive: false,
          isDesignatedVerifier: false,
          removedAt: now,
        },
      });

      await tx.userAccount.update({
        where: { id: currentStaff.userId },
        data: {
          isActive: false,
        },
      });

      await tx.userSession.updateMany({
        where: {
          userId: currentStaff.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      await tx.staffLoginStatusHistory.create({
        data: {
          staffId: currentStaff.id,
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
          targetId: currentStaff.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );
    });

    return jsonOk({ removed: true, staffId: staff.id });
  } catch (error: unknown) {
    if (error instanceof StaffRemovalError) {
      return jsonError(error.code, error.message, error.status);
    }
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
