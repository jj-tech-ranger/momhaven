import {
  AuditOutcome,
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

  const plan = await prisma.reminderPlan.findFirst({
    where: { id, motherId },
    include: { motherCompletion: { select: { id: true } } },
  });

  if (!plan) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (
    plan.state === ReminderPlanState.CANCELLED ||
    plan.state === ReminderPlanState.SUPERSEDED
  ) {
    return jsonError(
      "REMINDER_NOT_COMPLETABLE",
      "Cancelled or rescheduled reminders cannot be marked done.",
      409,
    );
  }

  if (plan.motherCompletion !== null) {
    return jsonError(
      "REMINDER_ALREADY_COMPLETED",
      "This reminder is already marked done.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const completion = await runAuditedTransaction(async (tx) => {
      // Strictly writes mother_completions only — NEVER touches clinic_attendances
      const created = await tx.motherCompletion.create({
        data: {
          planId: plan.id,
          completedAt: now,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "REMINDER_MARK_DONE",
          targetType: "REMINDER_PLAN",
          targetId: plan.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        planId: created.planId,
        completedAt: created.completedAt.toISOString(),
      };
    });

    return jsonOk(
      {
        completion,
        notice:
          "This records that you marked it done. It does not record clinic attendance.",
      },
      { status: 201 },
    );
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
