import {
  AuditOutcome,
  GrantState,
  NotificationTemplateCode,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { NEUTRAL_NOTIFICATIONS } from "@/lib/clinic-access";
import { systemClock } from "@/lib/clock";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const NOT_FOUND_MESSAGE = "This record is not available.";

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [
    UserRole.MOTHER,
    UserRole.CLINIC_ACCOUNT_HOLDER,
  ]);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
  }

  const relationship = await prisma.clinicRelationship.findUnique({
    where: { id },
    include: {
      clinic: { select: { id: true, name: true } },
      mother: { select: { id: true, userId: true } },
    },
  });

  if (!relationship) {
    return jsonError("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
  }

  const isOwned =
    auth.user.role === UserRole.MOTHER
      ? relationship.motherId === auth.user.motherId
      : relationship.clinicId === auth.user.clinicId;

  if (!isOwned) {
    return jsonError("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
  }

  if (relationship.currentState !== RelationshipState.APPROVED) {
    return jsonError(
      "INVALID_STATE",
      "Only an approved clinic connection can be ended.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const updatedRelationship = await tx.clinicRelationship.update({
        where: { id: relationship.id },
        data: {
          currentState: RelationshipState.ENDED,
          endedAt: now,
          endedByUserId: auth.user.userId,
        },
      });

      await tx.clinicRelationshipStateHistory.create({
        data: {
          relationshipId: relationship.id,
          actorUserId: auth.user.userId,
          state: RelationshipState.ENDED,
        },
      });

      const activeGrants = await tx.recordAccessGrant.findMany({
        where: {
          relationshipId: relationship.id,
          currentState: GrantState.ACTIVE,
        },
        select: { id: true },
      });

      if (activeGrants.length > 0) {
        await tx.recordAccessGrant.updateMany({
          where: {
            id: { in: activeGrants.map((grant) => grant.id) },
            currentState: GrantState.ACTIVE,
          },
          data: {
            currentState: GrantState.RELATIONSHIP_ENDED,
            revokedAt: now,
          },
        });

        await tx.recordAccessGrantStateHistory.createMany({
          data: activeGrants.map((grant) => ({
            grantId: grant.id,
            actorUserId: auth.user.userId,
            state: GrantState.RELATIONSHIP_ENDED,
          })),
        });
      }

      if (auth.user.role === UserRole.CLINIC_ACCOUNT_HOLDER) {
        await tx.inAppNotification.create({
          data: {
            userId: relationship.mother.userId,
            templateCode: NotificationTemplateCode.N_3,
            clinicName: relationship.clinic.name,
            messageText: NEUTRAL_NOTIFICATIONS.N_3(relationship.clinic.name),
          },
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId: relationship.clinicId,
          actionType: "CLINIC_RELATIONSHIP_END",
          targetType: "CLINIC_RELATIONSHIP",
          targetId: relationship.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        updatedRelationship,
        endedGrantCount: activeGrants.length,
      };
    });

    return jsonOk({
      relationship: {
        id: result.updatedRelationship.id,
        clinicId: result.updatedRelationship.clinicId,
        currentState: result.updatedRelationship.currentState,
        requestedAt: result.updatedRelationship.requestedAt.toISOString(),
        decidedAt: result.updatedRelationship.decidedAt
          ? result.updatedRelationship.decidedAt.toISOString()
          : null,
        endedAt: result.updatedRelationship.endedAt
          ? result.updatedRelationship.endedAt.toISOString()
          : null,
      },
      endedGrantCount: result.endedGrantCount,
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
