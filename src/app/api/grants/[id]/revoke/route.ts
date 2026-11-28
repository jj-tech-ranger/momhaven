import { AuditOutcome, GrantState, UserRole } from "@/generated/prisma/client";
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

  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const grant = await prisma.recordAccessGrant.findFirst({
    where: {
      id,
      motherId,
    },
    include: {
      clinic: { select: { name: true } },
    },
  });

  if (!grant) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (grant.currentState !== GrantState.ACTIVE) {
    return jsonError(
      "GRANT_NOT_ACTIVE",
      "This sharing grant is no longer active.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const updatedGrant = await runAuditedTransaction(async (tx) => {
      const revoked = await tx.recordAccessGrant.update({
        where: { id: grant.id },
        data: {
          currentState: GrantState.REVOKED,
          revokedAt: now,
        },
      });

      await tx.recordAccessGrantStateHistory.create({
        data: {
          grantId: grant.id,
          actorUserId: auth.user.userId,
          state: GrantState.REVOKED,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          clinicId: grant.clinicId,
          actionType: "RECORD_ACCESS_GRANT_REVOKE",
          targetType: "RECORD_ACCESS_GRANT",
          targetId: grant.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return revoked;
    });

    return jsonOk({
      grant: {
        id: updatedGrant.id,
        relationshipId: updatedGrant.relationshipId,
        clinicId: updatedGrant.clinicId,
        clinicName: grant.clinic.name,
        targetType: updatedGrant.targetType,
        pregnancyId: updatedGrant.pregnancyId,
        childId: updatedGrant.childId,
        currentState: updatedGrant.currentState,
        grantedAt: updatedGrant.grantedAt.toISOString(),
        revokedAt: updatedGrant.revokedAt
          ? updatedGrant.revokedAt.toISOString()
          : null,
      },
    });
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
