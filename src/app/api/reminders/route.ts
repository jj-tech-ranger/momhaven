import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
  PregnancyState,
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
import {
  computeEffectiveChildState,
  computeSixthBirthdayIso,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
import { formatDateOnly, resolveAuthorName } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import {
  computeNotifyAt,
  deriveReminderDisplayGroup,
  toNairobiDateIso,
} from "@/lib/reminders";

const ISO_DATETIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

const createReminderSchema = z.object({
  targetType: z.enum(["PREGNANCY", "CHILD", "BIRTH_EVENT", "MOTHER"]),
  targetId: z.string().uuid("Select a valid record."),
  title: z
    .string()
    .trim()
    .min(1, "Enter a reminder title.")
    .max(160, "Title must be 160 characters or fewer."),
  visitScheduledFor: z
    .string()
    .trim()
    .refine(
      (value) =>
        ISO_DATETIME_WITH_OFFSET.test(value) && !Number.isNaN(Date.parse(value)),
      "Enter a valid date and time with timezone offset.",
    ),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const rows = await prisma.reminderPlan.findMany({
    where: { motherId },
    orderBy: { visitScheduledFor: "asc" },
    include: {
      creatingClinic: { select: { id: true, name: true } },
      creatorUser: {
        select: {
          email: true,
          mother: { select: { fullName: true } },
          clinicStaffIdentity: { select: { fullName: true } },
          clinicFacility: { select: { name: true } },
        },
      },
      motherCompletion: true,
      clinicAttendance: {
        include: {
          clinic: { select: { id: true, name: true } },
          recordedByStaff: { select: { fullName: true } },
        },
      },
    },
  });

  const reminders = rows.map((plan) => {
    const clinicAttendances = plan.clinicAttendance
      ? [
          {
            id: plan.clinicAttendance.id,
            clinicId: plan.clinicAttendance.clinic.id,
            clinicName: plan.clinicAttendance.clinic.name,
            staffName: plan.clinicAttendance.recordedByStaff.fullName,
            attendedAt: plan.clinicAttendance.attendedAt.toISOString(),
            recordedAt: plan.clinicAttendance.recordedAt.toISOString(),
          },
        ]
      : [];

    return {
      id: plan.id,
      targetType: plan.targetType,
      targetId: plan.targetId,
      title: plan.title,
      visitScheduledFor: plan.visitScheduledFor.toISOString(),
      visitDateIso: toNairobiDateIso(plan.visitScheduledFor),
      notifyAt: plan.notifyAt.toISOString(),
      state: plan.state,
      supersededByPlanId: plan.supersededByPlanId,
      creatingClinic: plan.creatingClinic
        ? { id: plan.creatingClinic.id, name: plan.creatingClinic.name }
        : null,
      creatorName: resolveAuthorName(plan.creatorUser),
      sourceLabel: plan.creatingClinic ? "Clinic-entered" : "Mother-created",
      motherCompletion: plan.motherCompletion
        ? {
            id: plan.motherCompletion.id,
            completedAt: plan.motherCompletion.completedAt.toISOString(),
          }
        : null,
      clinicAttendances,
      displayGroup: deriveReminderDisplayGroup({
        state: plan.state,
        visitScheduledFor: plan.visitScheduledFor,
        motherCompletion: plan.motherCompletion,
      }),
      createdAt: plan.createdAt.toISOString(),
    };
  });

  return jsonOk({ reminders });
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createReminderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { targetType, targetId, title, visitScheduledFor } = parsed.data;
  const visitDate = new Date(visitScheduledFor);
  const visitDateIso = toNairobiDateIso(visitDate);

  let persistedTargetType: GrantTargetType = GrantTargetType.PREGNANCY;

  if (targetType === "MOTHER") {
    if (targetId !== motherId) {
      return jsonError("NOT_FOUND", "This record is not available.", 404);
    }
    persistedTargetType = GrantTargetType.PREGNANCY;
  } else if (targetType === "PREGNANCY") {
    const pregnancy = await prisma.pregnancyEpisode.findFirst({
      where: { id: targetId, motherId },
      select: { id: true, currentState: true },
    });
    if (!pregnancy) {
      return jsonError("NOT_FOUND", "This record is not available.", 404);
    }
    if (pregnancy.currentState !== PregnancyState.ACTIVE) {
      return jsonError(
        "PREGNANCY_CLOSED",
        "Reminders cannot be added to a closed pregnancy.",
        409,
      );
    }
    persistedTargetType = GrantTargetType.PREGNANCY;
  } else if (targetType === "BIRTH_EVENT") {
    const birthEvent = await prisma.birthEvent.findFirst({
      where: { id: targetId, pregnancy: { motherId } },
      select: { id: true },
    });
    if (!birthEvent) {
      return jsonError("NOT_FOUND", "This record is not available.", 404);
    }
    // Postnatal reminders survive pregnancy closure because targetId is birthEvent.id
    persistedTargetType = GrantTargetType.PREGNANCY;
  } else {
    const child = await prisma.childProfile.findFirst({
      where: { id: targetId, motherId },
      include: {
        profileEntries: { where: { isCurrent: true }, take: 1 },
      },
    });
    if (!child) {
      return jsonError("NOT_FOUND", "This record is not available.", 404);
    }
    const dobIso = child.profileEntries[0]
      ? formatDateOnly(child.profileEntries[0].dateOfBirth)
      : formatDateOnly(child.createdAt);
    const effectiveState = computeEffectiveChildState(
      child.currentState,
      dobIso,
    );
    if (effectiveState !== ChildState.ACTIVE) {
      return jsonError(
        "CHILD_NOT_ACTIVE",
        "Reminders cannot be added for this child record.",
        409,
      );
    }
    const sixthBirthdayIso = computeSixthBirthdayIso(dobIso);
    if (visitDateIso >= sixthBirthdayIso) {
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
    persistedTargetType = GrantTargetType.CHILD;
  }

  const notifyAt = computeNotifyAt(visitDate);
  const isPastDate = visitDateIso < todayInNairobi();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const reminder = await runAuditedTransaction(async (tx) => {
      const created = await tx.reminderPlan.create({
        data: {
          motherId,
          creatorUserId: auth.user.userId,
          creatingClinicId: null,
          targetType: persistedTargetType,
          targetId,
          title,
          visitScheduledFor: visitDate,
          notifyAt,
          state: ReminderPlanState.PLANNED,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "REMINDER_CREATE",
          targetType: "REMINDER_PLAN",
          targetId: created.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        targetType: created.targetType,
        targetId: created.targetId,
        title: created.title,
        visitScheduledFor: created.visitScheduledFor.toISOString(),
        visitDateIso,
        notifyAt: created.notifyAt.toISOString(),
        state: created.state,
        sourceLabel: "Mother-created" as const,
        displayGroup: deriveReminderDisplayGroup({
          state: created.state,
          visitScheduledFor: created.visitScheduledFor,
          motherCompletion: null,
        }),
        createdAt: created.createdAt.toISOString(),
      };
    });

    return jsonOk(
      {
        reminder,
        isPastDate,
        pastDateNotice: isPastDate
          ? "This date has passed, so no reminder will be sent."
          : null,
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
