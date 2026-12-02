import {
  AuditOutcome,
  Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ staffId: string }>;
}

class VerifierTransferError extends Error {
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

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const targetStaff = await tx.clinicStaffIdentity.findFirst({
        where: {
          id: staffId,
          clinicId,
        },
        select: {
          id: true,
          fullName: true,
          isActive: true,
          removedAt: true,
          isDesignatedVerifier: true,
        },
      });

      if (!targetStaff) {
        throw new VerifierTransferError(
          "NOT_FOUND",
          "This record is not available.",
          404,
        );
      }

      if (!targetStaff.isActive || targetStaff.removedAt !== null) {
        throw new VerifierTransferError(
          "STAFF_INACTIVE",
          "Only an active staff member can be assigned as designated verifier.",
          409,
        );
      }

      await tx.clinicStaffIdentity.updateMany({
        where: {
          clinicId,
          isDesignatedVerifier: true,
          id: { not: targetStaff.id },
        },
        data: {
          isDesignatedVerifier: false,
        },
      });

      if (!targetStaff.isDesignatedVerifier) {
        await tx.clinicStaffIdentity.update({
          where: { id: targetStaff.id },
          data: {
            isDesignatedVerifier: true,
          },
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.CLINIC_ACCOUNT_HOLDER,
          clinicId,
          actionType: "CLINIC_VERIFIER_ASSIGN",
          targetType: "CLINIC_STAFF_IDENTITY",
          targetId: targetStaff.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        staffId: targetStaff.id,
        fullName: targetStaff.fullName,
        isDesignatedVerifier: true,
      };
    });

    return jsonOk(result);
  } catch (error: unknown) {
    if (error instanceof VerifierTransferError) {
      return jsonError(error.code, error.message, error.status);
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "VERIFIER_CONFLICT",
        "Another verifier update was processed at the same time. Please try again.",
        409,
      );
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
