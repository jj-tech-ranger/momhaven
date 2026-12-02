import { z } from "zod";
import { AuditOutcome, Prisma, UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { systemClock } from "@/lib/clock";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ISO_DATETIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

const recordAttendanceSchema = z.object({
  attendedAt: z
    .string()
    .trim()
    .refine(
      (value) =>
        ISO_DATETIME_WITH_OFFSET.test(value) && !Number.isNaN(Date.parse(value)),
      "Enter a valid date and time with timezone offset.",
    )
    .optional(),
});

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

  const { id } = await context.params;
  const faultHeader = request.headers.get("x-test-fault-secret");

  if (!isValidUuid(id)) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const plan = await prisma.reminderPlan.findFirst({
    where: {
      id,
      creatingClinicId: clinicId,
    },
    include: {
      clinicAttendance: { select: { id: true } },
    },
  });

  if (!plan) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ATTENDANCE_RECORD",
            targetType: "REMINDER_PLAN",
            targetId: id,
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

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: plan.targetType,
    targetId: plan.targetId,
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
            actionType: "CLINIC_ATTENDANCE_RECORD",
            targetType: "REMINDER_PLAN",
            targetId: plan.id,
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

  if (plan.clinicAttendance !== null) {
    return jsonError(
      "ATTENDANCE_ALREADY_RECORDED",
      "Attendance has already been recorded for this reminder.",
      409,
    );
  }

  let rawBody: unknown = {};
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
    }
  }

  const parsed = recordAttendanceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const now = systemClock.now();
  const attendedAt = parsed.data.attendedAt
    ? new Date(parsed.data.attendedAt)
    : now;

  if (attendedAt.getTime() > now.getTime()) {
    return jsonError(
      "VALIDATION_ERROR",
      "Attendance timestamp cannot be in the future.",
      400,
      {
        attendedAt: ["Attendance timestamp cannot be in the future."],
      },
    );
  }

  try {
    const attendance = await runAuditedTransaction(async (tx) => {
      // Strictly writes clinic_attendances only — NEVER modifies mother_completions
      const created = await tx.clinicAttendance.create({
        data: {
          planId: plan.id,
          clinicId,
          recordedByStaffId: staffId,
          attendedAt,
        },
        include: {
          clinic: { select: { name: true } },
          recordedByStaff: { select: { fullName: true } },
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_ATTENDANCE_RECORD",
          targetType: "REMINDER_PLAN",
          targetId: plan.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        planId: created.planId,
        clinicId: created.clinicId,
        clinicName: created.clinic.name,
        staffName: created.recordedByStaff.fullName,
        attendedAt: created.attendedAt.toISOString(),
        recordedAt: created.recordedAt.toISOString(),
      };
    });

    return jsonOk({ attendance }, { status: 201 });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "ATTENDANCE_ALREADY_RECORDED",
        "Attendance has already been recorded for this reminder.",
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
