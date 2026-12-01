import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantState,
  GrantTargetType,
  PregnancyState,
  RelationshipState,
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
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { formatDateOnly, resolveAuthorName } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { computeNotifyAt, toNairobiDateIso } from "@/lib/reminders";

const ISO_DATETIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

const createClinicReminderSchema = z.object({
  targetType: z.enum(["PREGNANCY", "CHILD"]),
  targetId: z.string().uuid("Select a valid granted record."),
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
  sourceEntryId: z.string().uuid().optional().nullable(),
});

export async function GET(request: Request) {
  // Strictly HEALTHCARE_WORKER only (403 for CLINIC_ACCOUNT_HOLDER and MOTHER)
  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  const staffId = auth.user.staffId;
  if (!clinicId || !staffId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const reminders = await runAuditedTransaction(async (tx) => {
      const activeGrants = await tx.recordAccessGrant.findMany({
        where: {
          clinicId,
          currentState: GrantState.ACTIVE,
          relationship: { currentState: RelationshipState.APPROVED },
        },
        include: {
          child: {
            include: {
              profileEntries: { where: { isCurrent: true }, take: 1 },
            },
          },
        },
      });

      const grantedPregnancyIds = new Set<string>();
      const grantedChildLabels = new Map<string, string>();
      for (const grant of activeGrants) {
        if (
          grant.targetType === GrantTargetType.PREGNANCY &&
          grant.pregnancyId
        ) {
          grantedPregnancyIds.add(grant.pregnancyId);
        } else if (grant.targetType === GrantTargetType.CHILD && grant.childId) {
          const childName =
            grant.child?.profileEntries[0]?.fullName ?? "Unnamed child";
          grantedChildLabels.set(grant.childId, childName);
        }
      }

      // Strictly own clinic's reminders only; NEVER other clinics, mother-created, preferences, or delivery attempts
      const plans = await tx.reminderPlan.findMany({
        where: { creatingClinicId: clinicId },
        orderBy: { visitScheduledFor: "asc" },
        include: {
          mother: { select: { fullName: true } },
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
            where: { clinicId },
            include: {
              recordedByStaff: { select: { fullName: true } },
            },
          },
        },
      });

      const visible = plans
        .filter((plan) => {
          if (plan.targetType === GrantTargetType.PREGNANCY) {
            return grantedPregnancyIds.has(plan.targetId);
          }
          return grantedChildLabels.has(plan.targetId);
        })
        .map((plan) => {
          const targetLabel =
            plan.targetType === GrantTargetType.PREGNANCY
              ? "Pregnancy"
              : `Child · ${grantedChildLabels.get(plan.targetId) ?? "Unnamed child"}`;

          const clinicAttendances = plan.clinicAttendance
            ? [
                {
                  id: plan.clinicAttendance.id,
                  clinicId: plan.clinicAttendance.clinicId,
                  staffName: plan.clinicAttendance.recordedByStaff.fullName,
                  attendedAt: plan.clinicAttendance.attendedAt.toISOString(),
                  recordedAt: plan.clinicAttendance.recordedAt.toISOString(),
                },
              ]
            : [];

          return {
            id: plan.id,
            motherName: plan.mother.fullName,
            targetType: plan.targetType,
            targetId: plan.targetId,
            targetLabel,
            title: plan.title,
            visitScheduledFor: plan.visitScheduledFor.toISOString(),
            visitDateIso: toNairobiDateIso(plan.visitScheduledFor),
            notifyAt: plan.notifyAt.toISOString(),
            state: plan.state,
            creatorName: resolveAuthorName(plan.creatorUser),
            motherCompleted: plan.motherCompletion !== null,
            motherCompletedAt:
              plan.motherCompletion?.completedAt.toISOString() ?? null,
            clinicAttendances,
            createdAt: plan.createdAt.toISOString(),
          };
        });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_REMINDERS_LIST",
          targetType: "CLINIC_FACILITY",
          targetId: clinicId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return visible;
    });

    return jsonOk({ reminders });
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "This record could not be opened right now. Please try again.",
        500,
      );
    }
    throw error;
  }
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createClinicReminderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { targetType, targetId, title, visitScheduledFor, sourceEntryId } =
    parsed.data;
  const targetTypeEnum =
    targetType === "PREGNANCY"
      ? GrantTargetType.PREGNANCY
      : GrantTargetType.CHILD;
  const faultHeader = request.headers.get("x-test-fault-secret");

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: targetTypeEnum,
    targetId,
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
            actionType: "CLINIC_REMINDER_CREATE",
            targetType: "REMINDER_PLAN",
            targetId,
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

  const visitDate = new Date(visitScheduledFor);
  const visitDateIso = toNairobiDateIso(visitDate);

  if (targetTypeEnum === GrantTargetType.PREGNANCY) {
    const pregnancy = await prisma.pregnancyEpisode.findUnique({
      where: { id: targetId },
      select: { id: true, currentState: true },
    });
    if (!pregnancy) {
      return jsonError("FORBIDDEN", "You do not have access to this.", 403);
    }
    if (pregnancy.currentState !== PregnancyState.ACTIVE) {
      return jsonError(
        "PREGNANCY_CLOSED",
        "Reminders cannot be added to a closed pregnancy.",
        409,
      );
    }
  } else {
    const child = await prisma.childProfile.findUnique({
      where: { id: targetId },
      include: { profileEntries: { where: { isCurrent: true }, take: 1 } },
    });
    if (!child) {
      return jsonError("FORBIDDEN", "You do not have access to this.", 403);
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
  }

  const notifyAt = computeNotifyAt(visitDate);

  try {
    const reminder = await runAuditedTransaction(async (tx) => {
      const created = await tx.reminderPlan.create({
        data: {
          motherId: grant.motherId,
          creatorUserId: auth.user.userId,
          creatingClinicId: clinicId,
          sourceEntryId: sourceEntryId ?? null,
          targetType: targetTypeEnum,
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
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_REMINDER_CREATE",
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
        creatingClinicId: created.creatingClinicId,
        createdAt: created.createdAt.toISOString(),
      };
    });

    return jsonOk({ reminder }, { status: 201 });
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
