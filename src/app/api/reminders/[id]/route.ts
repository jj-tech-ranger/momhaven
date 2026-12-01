import { z } from "zod";
import {
  AuditOutcome,
  GrantTargetType,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { computeSixthBirthdayIso } from "@/lib/child";
import { formatDateOnly, isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import {
  computeNotifyAt,
  deriveReminderDisplayGroup,
  toNairobiDateIso,
} from "@/lib/reminders";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ISO_DATETIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

const patchReminderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CANCEL"),
  }),
  z.object({
    action: z.literal("RESCHEDULE"),
    title: z
      .string()
      .trim()
      .min(1, "Enter a reminder title.")
      .max(160, "Title must be 160 characters or fewer.")
      .optional(),
    visitScheduledFor: z
      .string()
      .trim()
      .refine(
        (value) =>
          ISO_DATETIME_WITH_OFFSET.test(value) &&
          !Number.isNaN(Date.parse(value)),
        "Enter a valid date and time with timezone offset.",
      ),
  }),
]);

export async function PATCH(request: Request, context: RouteContext) {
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
  });

  if (!plan) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = patchReminderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  if (plan.state !== ReminderPlanState.PLANNED) {
    return jsonError(
      "REMINDER_NOT_PLANNED",
      "Only planned reminders can be cancelled or rescheduled.",
      409,
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  if (parsed.data.action === "CANCEL") {
    try {
      const reminder = await runAuditedTransaction(async (tx) => {
        const updated = await tx.reminderPlan.update({
          where: { id: plan.id },
          data: { state: ReminderPlanState.CANCELLED },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.MOTHER,
            actionType: "REMINDER_CANCEL",
            targetType: "REMINDER_PLAN",
            targetId: updated.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          id: updated.id,
          targetType: updated.targetType,
          targetId: updated.targetId,
          title: updated.title,
          visitScheduledFor: updated.visitScheduledFor.toISOString(),
          notifyAt: updated.notifyAt.toISOString(),
          state: updated.state,
          displayGroup: deriveReminderDisplayGroup({
            state: updated.state,
            visitScheduledFor: updated.visitScheduledFor,
            motherCompletion: null,
          }),
        };
      });

      return jsonOk({ reminder });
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

  // RESCHEDULE
  const newVisitDate = new Date(parsed.data.visitScheduledFor);
  const newVisitDateIso = toNairobiDateIso(newVisitDate);
  const newTitle = parsed.data.title ?? plan.title;

  if (plan.targetType === GrantTargetType.CHILD) {
    const child = await prisma.childProfile.findFirst({
      where: { id: plan.targetId, motherId },
      include: { profileEntries: { where: { isCurrent: true }, take: 1 } },
    });
    if (child) {
      const dobIso = child.profileEntries[0]
        ? formatDateOnly(child.profileEntries[0].dateOfBirth)
        : formatDateOnly(child.createdAt);
      const sixthBirthdayIso = computeSixthBirthdayIso(dobIso);
      if (newVisitDateIso >= sixthBirthdayIso) {
        return jsonError(
          "CHILD_TRACKING_CUTOFF",
          `Tracking for this child ended on ${sixthBirthdayIso}. Entries dated on or after that day cannot be added.`,
          400,
          {
            visitScheduledFor: [
              `Tracking for this child ended on ${sixthBirthdayIso}. Entries dated on or after that day cannot be added.`,
            ],
          },
        );
      }
    }
  }

  const newNotifyAt = computeNotifyAt(newVisitDate);

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const newPlan = await tx.reminderPlan.create({
        data: {
          motherId,
          creatorUserId: auth.user.userId,
          creatingClinicId: null,
          targetType: plan.targetType,
          targetId: plan.targetId,
          title: newTitle,
          visitScheduledFor: newVisitDate,
          notifyAt: newNotifyAt,
          state: ReminderPlanState.PLANNED,
        },
      });

      await tx.reminderPlan.update({
        where: { id: plan.id },
        data: {
          state: ReminderPlanState.SUPERSEDED,
          supersededByPlanId: newPlan.id,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "REMINDER_RESCHEDULE",
          targetType: "REMINDER_PLAN",
          targetId: newPlan.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        reminder: {
          id: newPlan.id,
          targetType: newPlan.targetType,
          targetId: newPlan.targetId,
          title: newPlan.title,
          visitScheduledFor: newPlan.visitScheduledFor.toISOString(),
          visitDateIso: newVisitDateIso,
          notifyAt: newPlan.notifyAt.toISOString(),
          state: newPlan.state,
          displayGroup: deriveReminderDisplayGroup({
            state: newPlan.state,
            visitScheduledFor: newPlan.visitScheduledFor,
            motherCompletion: null,
          }),
        },
        supersededPlanId: plan.id,
      };
    });

    return jsonOk(result);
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
