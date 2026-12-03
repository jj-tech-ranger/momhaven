import {
  AuditOutcome,
  Prisma,
  RecordOrigin,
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
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ entryId: string }>;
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

  if (!auth.user.isDesignatedVerifier) {
    return jsonError(
      "FORBIDDEN_NOT_VERIFIER",
      "Only your clinic's designated verifier can verify entries.",
      403,
    );
  }

  const { entryId } = await context.params;
  if (!isValidUuid(entryId)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const entry = await prisma.recordEntry.findUnique({
    where: { id: entryId },
    include: {
      verificationEvent: { select: { id: true } },
      successorEntry: { select: { id: true } },
    },
  });

  if (!entry) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: entry.targetType,
    targetId: entry.targetId,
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
            actionType: "CLINIC_ENTRY_VERIFY",
            targetType: entry.recordType,
            targetId: entry.id,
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

  if (entry.origin !== RecordOrigin.CLINIC_RECORDED) {
    return jsonError(
      "INVALID_VERIFY_ORIGIN",
      "Mother-reported entries cannot be clinically verified.",
      400,
    );
  }

  if (entry.creatingClinicId !== clinicId) {
    return jsonError(
      "FORBIDDEN_CROSS_CLINIC_VERIFY",
      "You can only verify entries created by your own clinic.",
      403,
    );
  }

  if (entry.successorEntry !== null) {
    return jsonError(
      "ALREADY_SUPERSEDED",
      "Only the latest version of an entry can be verified.",
      409,
    );
  }

  if (entry.verificationEvent !== null) {
    return jsonError(
      "ALREADY_VERIFIED",
      "This entry has already been verified.",
      409,
    );
  }

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const verification = await tx.verificationEvent.create({
        data: {
          entryId: entry.id,
          verifierStaffId: staffId,
          clinicId,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_ENTRY_VERIFY",
          targetType: entry.recordType,
          targetId: entry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        entryId: entry.id,
        verificationStatus: "VERIFIED" as const,
        verifiedAt: verification.verifiedAt.toISOString(),
      };
    });

    return jsonOk(result);
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "ALREADY_VERIFIED",
        "This entry has already been verified.",
        409,
      );
    }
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
