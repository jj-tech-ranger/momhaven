import { z } from "zod";
import {
  AuditOutcome,
  NotificationTemplateCode,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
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

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

class RelationshipAlreadyDecidedError extends Error {}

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

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const relationship = await prisma.clinicRelationship.findFirst({
    where: {
      id,
      clinicId,
    },
    include: {
      clinic: { select: { name: true } },
      mother: { select: { userId: true } },
    },
  });

  if (!relationship) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (relationship.currentState !== RelationshipState.PENDING) {
    return jsonError(
      "INVALID_STATE",
      "Only pending connection requests can be decided.",
      409,
    );
  }

  const nextState =
    parsed.data.decision === "APPROVED"
      ? RelationshipState.APPROVED
      : RelationshipState.REJECTED;
  const templateCode =
    nextState === RelationshipState.APPROVED
      ? NotificationTemplateCode.N_1
      : NotificationTemplateCode.N_2;
  const messageText =
    nextState === RelationshipState.APPROVED
      ? NEUTRAL_NOTIFICATIONS.N_1(relationship.clinic.name)
      : NEUTRAL_NOTIFICATIONS.N_2(relationship.clinic.name);
  const actionType =
    nextState === RelationshipState.APPROVED
      ? "CLINIC_RELATIONSHIP_APPROVE"
      : "CLINIC_RELATIONSHIP_REJECT";

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    await runAuditedTransaction(async (tx) => {
      const updatedResult = await tx.clinicRelationship.updateMany({
        where: {
          id: relationship.id,
          currentState: RelationshipState.PENDING,
        },
        data: {
          currentState: nextState,
          decidedAt: now,
        },
      });

      if (updatedResult.count !== 1) {
        throw new RelationshipAlreadyDecidedError();
      }

      await tx.clinicRelationshipStateHistory.create({
        data: {
          relationshipId: relationship.id,
          actorUserId: auth.user.userId,
          state: nextState,
        },
      });

      await tx.inAppNotification.create({
        data: {
          userId: relationship.mother.userId,
          templateCode,
          clinicName: relationship.clinic.name,
          messageText,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.CLINIC_ACCOUNT_HOLDER,
          clinicId,
          actionType,
          targetType: "CLINIC_RELATIONSHIP",
          targetId: relationship.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );
    });

    return jsonOk({
      relationship: {
        id: relationship.id,
        clinicId: relationship.clinicId,
        currentState: nextState,
        requestedAt: relationship.requestedAt.toISOString(),
        decidedAt: now.toISOString(),
      },
    });
  } catch (error: unknown) {
    if (error instanceof RelationshipAlreadyDecidedError) {
      return jsonError(
        "ALREADY_DECIDED",
        "This connection request has already been decided.",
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
