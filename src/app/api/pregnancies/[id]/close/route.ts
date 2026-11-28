import {
  AuditOutcome,
  GrantTargetType,
  PregnancyState,
  ReminderPlanState,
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

  const pregnancy = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: { id: true, currentState: true },
  });

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (pregnancy.currentState !== PregnancyState.ACTIVE) {
    return jsonError(
      "PREGNANCY_ALREADY_CLOSED",
      "This pregnancy is already closed.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const updated = await runAuditedTransaction(async (tx) => {
      const closedPregnancy = await tx.pregnancyEpisode.update({
        where: { id: pregnancy.id },
        data: {
          currentState: PregnancyState.ENDED_WITHOUT_LIVE_BIRTH,
          closedAt: now,
        },
      });

      await tx.pregnancyStateHistory.create({
        data: {
          pregnancyId: pregnancy.id,
          actorUserId: auth.user.userId,
          state: PregnancyState.ENDED_WITHOUT_LIVE_BIRTH,
        },
      });

      await tx.reminderPlan.updateMany({
        where: {
          targetType: GrantTargetType.PREGNANCY,
          targetId: pregnancy.id,
          state: ReminderPlanState.PLANNED,
        },
        data: {
          state: ReminderPlanState.CANCELLED,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "PREGNANCY_CLOSE_WITHOUT_LIVE_BIRTH",
          targetType: "PREGNANCY",
          targetId: pregnancy.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return closedPregnancy;
    });

    return jsonOk({
      pregnancy: {
        id: updated.id,
        currentState: updated.currentState,
        createdAt: updated.createdAt.toISOString(),
        closedAt: updated.closedAt ? updated.closedAt.toISOString() : null,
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
